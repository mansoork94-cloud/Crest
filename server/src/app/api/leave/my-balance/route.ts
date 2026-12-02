import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { listPublicHolidays } from '@/lib/holidays';

function getTodayDubaiStr(): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(new Date());
}

function isSundayDate(dateStr: string): boolean {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return false;
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay() === 0;
}

function countInclusiveDays(start?: string | null, end?: string | null): number {
  if (!start) return 0;
  if (!end || end <= start) return 1;
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  if (!sy || !ey) return 1;
  const diff = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

function parseJson<T>(raw: any, fallback: T): T {
  if (raw == null) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function isUserAssignedInSchedule(schedule: any, uid: string): boolean {
  const offDayUids = parseJson<string[]>(schedule?.offDayUids, []);
  const dayInLieuUids = parseJson<string[]>(schedule?.dayInLieuUids, []);
  if (offDayUids.includes(uid) || dayInLieuUids.includes(uid)) return false;

  const assignments = parseJson<Record<string, Record<string, string[]>>>(schedule?.assignments, {});
  if (!assignments || typeof assignments !== 'object') return false;
  for (const catMap of Object.values(assignments)) {
    if (!catMap || typeof catMap !== 'object') continue;
    for (const arr of Object.values(catMap)) {
      if (Array.isArray(arr) && arr.includes(uid)) return true;
    }
  }
  return false;
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crest_session')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const payload = await verifySessionToken(token);
    if (!payload?.uid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const uid = payload.uid;
    const todayStr = getTodayDubaiStr();

    const [leaveRequests, holidays, schedules, attendances] = await Promise.all([
      db.leaveRequest.findMany({ where: { userId: uid }, orderBy: { startDate: 'desc' } }).catch(() => []),
      listPublicHolidays().catch(() => []),
      DataService.getCollection('schedules').catch(() => []),
      db.timeAttendance.findMany({ where: { userId: uid } }).catch(() => []),
    ]);

    const holidayByDate = new Map<string, { name: string; type: string }>();
    for (const h of holidays || []) {
      holidayByDate.set(h.date, { name: h.name, type: h.type });
    }

    // Settled holiday worked dates (via Approved Day in Lieu referencing swapWithDate)
    const settledWorkedDates = new Set<string>();
    let leavesTakenDays = 0;
    let compOffConsumedDays = 0; // Regular Leave / Day in Lieu / Advance Leave days that offset Holiday Work
    let explicitAdvanceDays = 0;
    let lieuPendingCount = 0;

    const upcomingLeaves: Array<{
      id: string;
      requestType: string;
      startDate: string;
      endDate: string;
      days: number;
      reason: string;
      isAdvance: boolean;
    }> = [];

    for (const lv of leaveRequests || []) {
      const rt = String(lv.requestType || 'Leave');
      const rtLower = rt.toLowerCase();
      if (!rtLower.includes('leave') && !rtLower.includes('lieu') && !rtLower.includes('off') && !rtLower.includes('swap')) {
        continue;
      }

      const status = String(lv.status || '');
      const s = String(lv.startDate || '').slice(0, 10);
      const e = String(lv.endDate || s).slice(0, 10);
      const days = countInclusiveDays(s, e);

      if (status === 'Taken Back (Lieu Pending)') {
        lieuPendingCount += 1;
        continue;
      }

      if (status === 'Approved') {
        if (lv.swapWithDate) {
          settledWorkedDates.add(String(lv.swapWithDate).slice(0, 10));
        }

        const isAnnualOrSick = rtLower.includes('annual') || rtLower.includes('sick');
        const isExplicitAdvance = rtLower.includes('advance');
        const isFuture = Boolean(s && s > todayStr);

        leavesTakenDays += days;
        if (!isAnnualOrSick) {
          compOffConsumedDays += days;
        }
        if (isExplicitAdvance) {
          explicitAdvanceDays += days;
        }

        if (isFuture || isExplicitAdvance) {
          upcomingLeaves.push({
            id: lv.id,
            requestType: rt,
            startDate: s,
            endDate: e,
            days,
            reason: lv.reason || '',
            isAdvance: isExplicitAdvance || isFuture,
          });
        }
      }
    }

    // Detect Sundays & Public Holidays worked by this user
    const workedHolidayDates = new Map<string, { date: string; holidayName: string; isSettled: boolean }>();

    const recordHolidayWork = (dateStr: string) => {
      if (!dateStr) return;
      const customHoliday = holidayByDate.get(dateStr);
      const sunday = isSundayDate(dateStr);
      if (!customHoliday && !sunday) return;
      if (workedHolidayDates.has(dateStr)) return;
      workedHolidayDates.set(dateStr, {
        date: dateStr,
        holidayName: customHoliday ? customHoliday.name : 'Sunday (Weekly Holiday)',
        isSettled: settledWorkedDates.has(dateStr),
      });
    };

    for (const s of schedules || []) {
      const d = String((s as any)?.date || '').slice(0, 10);
      if (!d) continue;
      if (!holidayByDate.has(d) && !isSundayDate(d)) continue;
      if (isUserAssignedInSchedule(s, uid)) {
        recordHolidayWork(d);
      }
    }

    for (const a of attendances || []) {
      const d = String(a.date || (a.checkInTime ? new Date(a.checkInTime).toISOString().slice(0, 10) : '')).slice(0, 10);
      if (!d) continue;
      if (!holidayByDate.has(d) && !isSundayDate(d)) continue;
      recordHolidayWork(d);
    }

    const allWorkedHolidays = Array.from(workedHolidayDates.values()).sort((a, b) => a.date.localeCompare(b.date));
    // Auto-settle remaining worked holidays using unlinked comp-off/off-day leaves taken (oldest first)
    const explicitlySettledCount = allWorkedHolidays.filter((h) => h.isSettled).length;
    let remainingPool = Math.max(0, compOffConsumedDays - explicitlySettledCount);
    for (const h of allWorkedHolidays) {
      if (!h.isSettled && remainingPool > 0) {
        h.isSettled = true;
        remainingPool -= 1;
      }
    }

    const totalEarnedDays = allWorkedHolidays.length + lieuPendingCount;
    const netBalance = totalEarnedDays - compOffConsumedDays;
    const leaveBalanceDays = Math.max(0, netBalance);
    const advanceLeaveDays = Math.max(explicitAdvanceDays, netBalance < 0 ? Math.abs(netBalance) : 0);
    const owedHolidayDates = allWorkedHolidays
      .filter((h) => !h.isSettled)
      .sort((a, b) => b.date.localeCompare(a.date));

    return NextResponse.json({
      leaveBalanceDays,
      advanceLeaveDays,
      leavesTakenDays,
      holidaysWorkedCount: allWorkedHolidays.length,
      lieuPendingCount,
      isSettled: leaveBalanceDays === 0 && advanceLeaveDays === 0,
      owedHolidayDates: owedHolidayDates.slice(0, 10),
      upcomingLeaves: upcomingLeaves.slice(0, 10),
    });
  } catch (error: any) {
    console.error('[MyLeaveBalance] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load leave balance' }, { status: 500 });
  }
}
