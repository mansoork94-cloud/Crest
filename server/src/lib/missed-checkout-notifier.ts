import { db } from '@/lib/db';
import { sendFcmPushToUser } from '@/lib/fcm';
import { DataService } from '@/services/data-service';
import { publishRealtimeEvent } from '@/lib/realtime-bus';
import { getAttendancePolicy } from '@/lib/attendance-policy-server';

const CHECK_INTERVAL_MS = 60_000;
const REMINDER_TITLE = 'Missed Check-Out Reminder';
const REMINDER_URL = '/attendance';

const DUTY_END_HOUR = Number.parseInt(process.env.ATTENDANCE_DUTY_END_HOUR || '18', 10) || 18;
const DUTY_END_MINUTE = Number.parseInt(process.env.ATTENDANCE_DUTY_END_MINUTE || '0', 10) || 0;
const REMINDER_DELAY_MINUTES =
  Number.parseInt(process.env.ATTENDANCE_CHECKOUT_REMINDER_DELAY_MINUTES || '30', 10) || 30;

interface MissedCheckoutMonitorState {
  started: boolean;
  inFlight: boolean;
  timer: ReturnType<typeof setInterval> | null;
  notifiedKeys: Set<string>;
  lastClearedDate: string;
}

const globalForMonitor = globalThis as unknown as {
  __crestMissedCheckoutMonitor?: MissedCheckoutMonitorState;
};

function getMonitorState(): MissedCheckoutMonitorState {
  if (!globalForMonitor.__crestMissedCheckoutMonitor) {
    globalForMonitor.__crestMissedCheckoutMonitor = {
      started: false,
      inFlight: false,
      timer: null,
      notifiedKeys: new Set<string>(),
      lastClearedDate: '',
    };
  }
  return globalForMonitor.__crestMissedCheckoutMonitor;
}

function getDubaiTimeParts(date = new Date()): {
  dateStr: string;
  hour: number;
  minute: number;
  minutesSinceMidnight: number;
} {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const y = Number(get('year'));
  const m = Number(get('month'));
  const d = Number(get('day'));
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));

  const dateStr = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return {
    dateStr,
    hour,
    minute,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

function formatDutyEndLabel(hour: number, minute: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const mm = String(minute).padStart(2, '0');
  return `${h12}:${mm} ${period}`;
}

/**
 * Checks for today's open TimeAttendance records (checkOutTime is null) once
 * 30 minutes have elapsed past duty end time (default 18:00 Asia/Dubai -> 18:30).
 * Never auto-checks-out staff; only sends an in-app + FCM push reminder once per day.
 */
export async function checkAndNotifyMissedCheckouts(now = new Date()): Promise<number> {
  const state = getMonitorState();
  if (state.inFlight) return 0;

  const dubaiNow = getDubaiTimeParts(now);
  if (state.lastClearedDate !== dubaiNow.dateStr) {
    state.notifiedKeys.clear();
    state.lastClearedDate = dubaiNow.dateStr;
  }

  const policy = await getAttendancePolicy();
  const [policyEndHour, policyEndMin] = String(policy.dutyEndTime || '18:00').split(':').map(Number);
  const dutyEndHour = !Number.isNaN(policyEndHour) ? policyEndHour : DUTY_END_HOUR;
  const dutyEndMinute = !Number.isNaN(policyEndMin) ? policyEndMin : DUTY_END_MINUTE;
  const reminderDelayMinutes = policy.missedCheckoutReminderMinutes ?? REMINDER_DELAY_MINUTES;

  const dutyEndMinutes = dutyEndHour * 60 + dutyEndMinute;
  const triggerMinutes = dutyEndMinutes + reminderDelayMinutes;
  if (dubaiNow.minutesSinceMidnight < triggerMinutes) {
    return 0;
  }

  state.inFlight = true;
  let sentCount = 0;

  try {
    const openAttendances = await db.timeAttendance.findMany({
      where: {
        date: dubaiNow.dateStr,
        checkOutTime: null,
      },
      select: {
        id: true,
        userId: true,
        checkInTime: true,
      },
    });

    if (openAttendances.length === 0) {
      return 0;
    }

    const candidates = openAttendances.filter((att) => {
      const key = `${dubaiNow.dateStr}:${att.id}`;
      if (state.notifiedKeys.has(key)) return false;

      // Only remind staff who checked in before duty end time
      const checkInDate = new Date(att.checkInTime);
      if (!Number.isNaN(checkInDate.getTime())) {
        const checkInDubai = getDubaiTimeParts(checkInDate);
        if (checkInDubai.dateStr === dubaiNow.dateStr && checkInDubai.minutesSinceMidnight >= dutyEndMinutes) {
          return false;
        }
      }
      return true;
    });

    if (candidates.length === 0) {
      return 0;
    }

    const candidateUserIds = Array.from(new Set(candidates.map((c) => c.userId)));
    const dubaiStartOfDay = new Date(`${dubaiNow.dateStr}T00:00:00+04:00`);

    const [activeUsers, existingTodayAlerts] = await Promise.all([
      db.user.findMany({
        where: {
          id: { in: candidateUserIds },
          status: 'active',
        },
        select: {
          id: true,
          role: true,
        },
      }),
      db.appNotification.findMany({
        where: {
          userId: { in: candidateUserIds },
          title: REMINDER_TITLE,
          createdAt: { gte: dubaiStartOfDay },
        },
        select: {
          userId: true,
        },
      }),
    ]);

    const eligibleUserIds = new Set(
      activeUsers
        .filter((u) => String(u.role || '').toLowerCase() !== 'client')
        .map((u) => u.id)
    );
    const alreadyNotifiedUserIds = new Set(existingTodayAlerts.map((n) => n.userId));
    const dutyEndLabel = formatDutyEndLabel(dutyEndHour, dutyEndMinute);
    const body = `Your duty time ended at ${dutyEndLabel} and you have not checked out yet. Please check out now or submit a Missed Check-Out request.`;

    for (const att of candidates) {
      const key = `${dubaiNow.dateStr}:${att.id}`;
      if (!eligibleUserIds.has(att.userId) || alreadyNotifiedUserIds.has(att.userId)) {
        state.notifiedKeys.add(key);
        continue;
      }

      try {
        await db.appNotification.create({
          data: {
            userId: att.userId,
            title: REMINDER_TITLE,
            body,
            url: REMINDER_URL,
            read: false,
          },
        });
        await sendFcmPushToUser(att.userId, REMINDER_TITLE, body, REMINDER_URL);
        state.notifiedKeys.add(key);
        alreadyNotifiedUserIds.add(att.userId);
        sentCount += 1;
      } catch (err) {
        console.error(`[MissedCheckoutMonitor] Failed to notify user ${att.userId}:`, err);
      }
    }

    if (sentCount > 0) {
      DataService.invalidateCache('appNotifications');
      publishRealtimeEvent('appNotifications', undefined, 'create');
    }

    return sentCount;
  } catch (err) {
    console.error('[MissedCheckoutMonitor] Check failed:', err);
    return 0;
  } finally {
    state.inFlight = false;
  }
}

export function ensureMissedCheckoutMonitorStarted(): void {
  const state = getMonitorState();
  if (state.started) return;
  state.started = true;

  // Run an initial check shortly after startup, then every 60 seconds
  const initialTimer = setTimeout(() => {
    void checkAndNotifyMissedCheckouts();
  }, 5_000);
  initialTimer.unref?.();

  state.timer = setInterval(() => {
    void checkAndNotifyMissedCheckouts();
  }, CHECK_INTERVAL_MS);
  state.timer.unref?.();
}
