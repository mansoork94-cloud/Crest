import { DataService } from '@/services/data-service';
import { listPublicHolidays } from '@/lib/holidays';

function parseJson<T>(raw: any, fallback: T): T {
  if (raw == null) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getDubaiTodayStr(now = new Date()): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(now).slice(0, 10);
}

export function isUserAssignedInSchedule(schedule: any, userId: string): boolean {
  if (!schedule || !userId) return false;

  const offDayUids = parseJson<string[]>(schedule.offDayUids, []);
  const dayInLieuUids = parseJson<string[]>(schedule.dayInLieuUids, []);
  if (
    (Array.isArray(offDayUids) && offDayUids.includes(userId)) ||
    (Array.isArray(dayInLieuUids) && dayInLieuUids.includes(userId))
  ) {
    return false;
  }

  const assignments = parseJson<Record<string, Record<string, any>>>(schedule.assignments, {});
  if (!assignments || typeof assignments !== 'object') return false;

  for (const catMap of Object.values(assignments)) {
    if (!catMap || typeof catMap !== 'object') continue;
    for (const uids of Object.values(catMap)) {
      if (Array.isArray(uids) && uids.includes(userId)) {
        return true;
      }
    }
  }
  return false;
}

export interface HolidayCheckInGuardResult {
  blocked: boolean;
  holidayName?: string;
  holidayType?: string;
  reason?: string;
}

/**
 * Blocks self check-in when `dateStr` is a configured Public Holiday
 * and `userId` has no schedule assigned for that date.
 */
export async function checkHolidayCheckInBlock(
  userId: string,
  dateStr?: string | null
): Promise<HolidayCheckInGuardResult> {
  const cleanUid = String(userId || '').trim();
  const targetDate = String(dateStr || '').trim().slice(0, 10) || getDubaiTodayStr();
  if (!cleanUid || !targetDate) return { blocked: false };

  const holidays = await listPublicHolidays().catch(() => []);
  const holiday = (holidays || []).find((h) => String(h.date || '').slice(0, 10) === targetDate);
  if (!holiday) {
    return { blocked: false };
  }

  const schedules = await DataService.getCollection('schedules').catch(() => []);
  const daySchedule = (schedules || []).find(
    (s: any) => String(s?.date || '').slice(0, 10) === targetDate
  );

  if (daySchedule && isUserAssignedInSchedule(daySchedule, cleanUid)) {
    return { blocked: false };
  }

  const holidayType = holiday.type || 'Public Holiday';
  const holidayName = holiday.name || 'Holiday';
  return {
    blocked: true,
    holidayName,
    holidayType,
    reason: `Check-in is not allowed on ${holidayType} (${holidayName}) because no schedule is assigned to you for today.`,
  };
}
