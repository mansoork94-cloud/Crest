import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { listPublicHolidays } from '@/lib/holidays';
import { getSpecialDayForDate } from '@/lib/special-days';

export const dynamic = 'force-dynamic';

function isSundayDate(dateStr: string): boolean {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return false;
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay() === 0;
}

function buildHolidayGreeting(holiday?: { name: string; type: string; note?: string } | null): string {
  if (!holiday) {
    return '☀️ Happy Sunday! Enjoy your well-deserved weekly rest day.';
  }
  const name = holiday.name || 'Holiday';
  const lower = name.toLowerCase();
  let greeting = `🎉 Happy ${name}! Wishing you a relaxing and wonderful holiday!`;
  if (lower.includes('eid')) {
    greeting = `🌙 Eid Mubarak! Wishing you and your family joy, peace, and blessings on ${name}.`;
  } else if (lower.includes('national day')) {
    greeting = `🇦🇪 Happy ${name}! Wishing you a proud and joyful holiday with your loved ones.`;
  } else if (lower.includes('new year')) {
    greeting = `✨ Happy ${name}! Wishing you a wonderful and successful year ahead.`;
  } else if (lower.includes('christmas')) {
    greeting = `🎄 Merry Christmas! Wishing you warmth, peace, and happiness.`;
  } else if (lower.includes('diwali') || lower.includes('deepavali')) {
    greeting = `🪔 Happy Diwali! Wishing you light, happiness, and prosperity.`;
  } else if (lower.includes('ramadan')) {
    greeting = `🌙 Ramadan Kareem! Wishing you peace and blessings.`;
  }
  const extra = holiday.note?.trim();
  return extra ? `${greeting} • ${extra}` : greeting;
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

function extractUids(raw: any): string[] {
  const parsed = parseJson<any>(raw, []);
  if (Array.isArray(parsed)) {
    return parsed
      .map((item) => (typeof item === 'string' ? item : item?.uid || item?.userId || item?.id || ''))
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  }
  return [];
}

function getDubaiNowParts(now = new Date()): {
  todayStr: string;
  tomorrowStr: string;
  hour: number;
} {
  // Always evaluate 6:00 PM cutoff in Asia/Dubai (UAE, UTC+4)
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const y = Number(get('year'));
  const m = Number(get('month'));
  const d = Number(get('day'));
  const hour = Number(get('hour')) % 24;

  const todayStr = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const tomorrowUtc = new Date(Date.UTC(y, m - 1, d + 1));
  const tomorrowStr = `${tomorrowUtc.getUTCFullYear()}-${String(tomorrowUtc.getUTCMonth() + 1).padStart(2, '0')}-${String(tomorrowUtc.getUTCDate()).padStart(2, '0')}`;
  return { todayStr, tomorrowStr, hour };
}

function sameDate(val: any, targetDate: string): boolean {
  if (!val || typeof val !== 'string') return false;
  return val.trim().startsWith(targetDate);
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

    const [
      schedules,
      users,
      projects,
      troubleshootings,
      generalTasks,
      amcs,
      siteVisits,
      inspections,
      meetings,
      tickets,
      holidays,
    ] = await Promise.all([
      DataService.getCollection('schedules').catch(() => []),
      DataService.getCollection('users').catch(() => []),
      DataService.getCollection('projects').catch(() => []),
      DataService.getCollection('troubleshooting').catch(() => []),
      DataService.getCollection('generalTasks').catch(() => []),
      DataService.getCollection('amcs').catch(() => []),
      DataService.getCollection('siteVisits').catch(() => []),
      DataService.getCollection('inspections').catch(() => []),
      DataService.getCollection('meetings').catch(() => []),
      DataService.getCollection('tickets').catch(() => []),
      listPublicHolidays().catch(() => []),
    ]);

    const holidayByDate = new Map<string, { name: string; type: string; note: string }>();
    for (const h of holidays || []) {
      holidayByDate.set(h.date, { name: h.name, type: h.type, note: h.note || '' });
    }

    const { todayStr, tomorrowStr, hour: dubaiHour } = getDubaiNowParts();
    const todaySpecialDay = getSpecialDayForDate(todayStr, holidayByDate.get(todayStr) || null);

    const sortedSchedules = [...(schedules || [])]
      .filter((s: any) => s?.date)
      .sort((a: any, b: any) => String(b.date).localeCompare(String(a.date)));

    const todaySchedule = sortedSchedules.find((s: any) => String(s.date).startsWith(todayStr)) || null;
    const tomorrowSchedule = sortedSchedules.find((s: any) => String(s.date).startsWith(tomorrowStr)) || null;
    const latestOnOrBeforeToday =
      sortedSchedules.find((s: any) => String(s.date).slice(0, 10) <= todayStr) || null;

    // If tomorrow (after 6 PM) or today is a Public Holiday / Sunday and has no schedule saved, show the holiday directly
    const preferredDate = dubaiHour >= 18 && (tomorrowSchedule || holidayByDate.has(tomorrowStr)) ? tomorrowStr : todayStr;
    const preferredSchedule = preferredDate === tomorrowStr ? tomorrowSchedule : todaySchedule;
    const preferredHoliday = holidayByDate.get(preferredDate) || null;

    if (!preferredSchedule && (preferredHoliday || isSundayDate(preferredDate))) {
      return NextResponse.json({
        date: preferredDate,
        isToday: preferredDate === todayStr,
        dayStatus: preferredHoliday
          ? `🎉 ${preferredHoliday.type}: ${preferredHoliday.name}`
          : '☀️ Sunday — Weekly Holiday',
        offDayNote: buildHolidayGreeting(preferredHoliday),
        specialDay: todaySpecialDay,
        items: [],
      });
    }

    // After 6:00 PM (18:00), automatically display tomorrow's schedule if assigned
    const chosen =
      dubaiHour >= 18
        ? tomorrowSchedule || todaySchedule || latestOnOrBeforeToday || sortedSchedules[0] || null
        : todaySchedule || latestOnOrBeforeToday || sortedSchedules[0] || null;

    if (!chosen) {
      return NextResponse.json({
        date: todayStr,
        isToday: true,
        dayStatus: null,
        offDayNote: null,
        specialDay: todaySpecialDay,
        items: [],
      });
    }

    const targetDate = String(chosen.date).slice(0, 10);

    const userNameById = new Map<string, string>();
    for (const u of users || []) {
      const id = u.uid || u.id;
      if (id) {
        userNameById.set(id, u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || id);
      }
    }

    const assignments = parseJson<Record<string, Record<string, string[]>>>(chosen.assignments, {});
    const times = parseJson<Record<string, Record<string, string>>>(chosen.times, {});
    const notes = parseJson<Record<string, Record<string, string>>>(chosen.notes, {});
    const offDayUids = parseJson<string[]>(chosen.offDayUids, []);
    const dayInLieuUids = parseJson<string[]>(chosen.dayInLieuUids, []);
    const restDaySwapUids = parseJson<string[]>(chosen.restDaySwapUids, []);

    let dayStatus: string | null = null;
    const userApprovedLeaves = await db.leaveRequest
      .findMany({ where: { userId: uid, status: 'Approved' } })
      .catch(() => []);
    const matchingLeave = userApprovedLeaves.find((lv) => {
      const s = String(lv.startDate || '').slice(0, 10);
      const e = String(lv.endDate || s).slice(0, 10);
      const rt = String(lv.requestType || 'Leave').toLowerCase();
      return s && targetDate >= s && targetDate <= e && (rt.includes('leave') || rt.includes('lieu') || rt.includes('off'));
    });

    if (matchingLeave) dayStatus = matchingLeave.requestType || 'Approved Leave';
    else if (offDayUids.includes(uid)) dayStatus = 'Off Day';
    else if (dayInLieuUids.includes(uid)) dayStatus = 'Day in Lieu';
    else if (restDaySwapUids.includes(uid)) dayStatus = 'Rest Day Swap';

    const items: Array<{
      category: string;
      itemId: string;
      title: string;
      subtitle: string;
      time: string | null;
      note: string | null;
      teammates: string;
      status: string | null;
      isCompleted: boolean;
    }> = [];
    const seenKeys = new Set<string>();

    const pushIfAssigned = (
      categoryKey: string,
      label: string,
      id: string,
      targetId: string,
      title: string,
      subtitle: string,
      defaultUids: string[],
      fallbackTime?: string | null,
      itemStatus?: string | null,
      isCompleted: boolean = false
    ) => {
      const catOverrideMap = assignments?.[categoryKey] || {};
      const hasOverride = Object.prototype.hasOwnProperty.call(catOverrideMap, id);
      const effectiveUids = hasOverride
        ? (Array.isArray(catOverrideMap[id]) ? catOverrideMap[id] : [])
        : defaultUids;

      if (!effectiveUids.includes(uid)) return;

      const dedupeKey = `${label}::${targetId}::${id}`;
      if (seenKeys.has(dedupeKey)) return;
      seenKeys.add(dedupeKey);

      const teammates = Array.from(new Set(effectiveUids))
        .filter((u) => u !== uid)
        .map((u) => userNameById.get(u) || '')
        .filter(Boolean)
        .join(', ');

      items.push({
        category: label,
        itemId: targetId,
        title,
        subtitle,
        time: times?.[categoryKey]?.[id] || fallbackTime || null,
        note: notes?.[categoryKey]?.[id] || null,
        teammates,
        status: itemStatus || null,
        isCompleted,
      });
    };

    const hasUserLoggedWorkOnDate = (rawLogs: any): boolean => {
      const logs = parseJson<any[]>(rawLogs, []);
      return logs.some((log: any) => {
        if (!sameDate(log?.date, targetDate)) return false;
        if (log?.createdByUid === uid) return true;
        const logUsers = parseJson<any[]>(log?.users, []);
        return logUsers.some((u: any) => (u?.uid || u?.id) === uid);
      });
    };

    const areAllScopesDone = (rawScopes: any): boolean => {
      const scopes = parseJson<any[]>(rawScopes, []);
      const allTasks = scopes.flatMap((ws: any) => (Array.isArray(ws?.tasks) ? ws.tasks : []));
      return allTasks.length > 0 && allTasks.every((t: any) => String(t?.status || '').toLowerCase() === 'done');
    };

    // 1. Projects & Multi-Site Projects — ONLY show when explicitly assigned on this day's schedule
    for (const p of projects || []) {
      const hasExplicitOverride =
        Object.prototype.hasOwnProperty.call(assignments?.projects || {}, p.id);

      if (hasExplicitOverride) {
        const projAllDone = areAllScopesDone(p.workScopes);
        const projLoggedToday = hasUserLoggedWorkOnDate(p.groupWorkLogs);
        const projCompleted = projAllDone || projLoggedToday;
        pushIfAssigned(
          'projects',
          'Project',
          p.id,
          p.id,
          p.name || 'Project',
          p.clientName || p.category || '',
          [],
          null,
          projAllDone ? 'Completed' : projLoggedToday ? 'Logged' : null,
          projCompleted
        );
      }

      const sites = parseJson<any[]>(p.projectSites, []);
      for (const site of sites) {
        if (!site?.id) continue;
        const hasSiteOverride = Object.prototype.hasOwnProperty.call(assignments?.projectSites || {}, site.id);
        if (hasSiteOverride) {
          const siteAllDone = areAllScopesDone(site.workScopes);
          const siteLoggedToday = hasUserLoggedWorkOnDate(site.groupWorkLogs) || hasUserLoggedWorkOnDate(p.groupWorkLogs);
          const siteCompleted = siteAllDone || siteLoggedToday;
          pushIfAssigned(
            'projectSites',
            'Project',
            site.id,
            p.id,
            `${p.name || 'Project'} • ${site.name || 'Site'}`,
            p.clientName || p.category || '',
            [],
            null,
            siteAllDone ? 'Completed' : siteLoggedToday ? 'Logged' : null,
            siteCompleted
          );
        }
      }
    }

    // 2. Troubleshootings (scheduled on targetDate or explicitly overridden — keep Resolved ones so they show a tick mark!)
    for (const ts of troubleshootings || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.troubleshootings || {}, ts.id);
      const isForDate = sameDate(ts.sessionDate, targetDate) || sameDate(ts.date, targetDate);
      const statusLower = String(ts.status || '').toLowerCase();
      const isCancelled = statusLower === 'cancelled';
      const isResolved = statusLower === 'resolved' || statusLower === 'completed';
      if (!hasOverride && (!isForDate || isCancelled)) continue;

      const defaultUids = Array.from(
        new Set([
          ...extractUids(ts.memberUids),
          ...extractUids(ts.members),
          ...extractUids(ts.assistanceUids),
          ...(ts.assistanceUid ? [ts.assistanceUid] : []),
        ])
      );
      pushIfAssigned(
        'troubleshootings',
        'Troubleshooting',
        ts.id,
        ts.id,
        ts.title || 'Troubleshooting Session',
        [ts.clientName, ts.supportType].filter(Boolean).join(' • '),
        defaultUids,
        null,
        ts.status || null,
        isResolved
      );
    }

    // 3. General Tasks
    for (const gt of generalTasks || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.generalTasks || {}, gt.id);
      const isForDate = sameDate(gt.taskDate, targetDate) || sameDate(gt.dueDate, targetDate);
      const statusLower = String(gt.status || '').toLowerCase();
      const isDone = statusLower === 'done' || statusLower === 'completed';
      if (!hasOverride && (!isForDate || statusLower === 'cancelled')) continue;

      const defaultUids = Array.from(
        new Set([
          ...extractUids(gt.memberUids),
          ...extractUids(gt.members),
          ...extractUids(gt.assistanceUids),
          ...extractUids(gt.assistance),
          ...(gt.assignedToUid ? [gt.assignedToUid] : []),
        ])
      );
      pushIfAssigned(
        'generalTasks',
        'General Task',
        gt.id,
        gt.id,
        gt.title || gt.name || 'General Task',
        [gt.clientName, gt.priority].filter(Boolean).join(' • '),
        defaultUids,
        gt.timeIn || null,
        gt.status || null,
        isDone
      );
    }

    // 4. AMC PPM Visits
    for (const amc of amcs || []) {
      const visits = parseJson<any[]>(amc.ppmVisits, []);
      for (const v of visits) {
        if (!v?.id) continue;
        const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.ppmVisits || {}, v.id);
        const isForDate = sameDate(v.scheduledDate, targetDate);
        if (!hasOverride && !isForDate) continue;

        const defaultUids = Array.from(
          new Set([...extractUids(v.members), ...extractUids(v.technicianUids)])
        );
        const isDone = String(v.status || '').toLowerCase() === 'completed';
        pushIfAssigned(
          'ppmVisits',
          'PPM Visit',
          v.id,
          amc.id,
          amc.name || 'PPM Visit',
          [amc.clientName, v.scheduledDate].filter(Boolean).join(' • '),
          defaultUids,
          null,
          v.status || null,
          isDone
        );
      }
    }

    // 5. Site Visits
    for (const sv of siteVisits || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.siteVisits || {}, sv.id);
      const isForDate = sameDate(sv.date, targetDate);
      if (!hasOverride && !isForDate) continue;

      const defaultUids = Array.from(new Set([...extractUids(sv.memberUids), ...extractUids(sv.members)]));
      const isDone = String(sv.status || '').toLowerCase() === 'completed';
      pushIfAssigned(
        'siteVisits',
        'Site Visit',
        sv.id,
        sv.id,
        sv.title || 'Site Visit',
        sv.clientName || '',
        defaultUids,
        sv.time || null,
        sv.status || null,
        isDone
      );
    }

    // 6. Inspections
    for (const insp of inspections || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.inspections || {}, insp.id);
      const isForDate = sameDate(insp.date, targetDate);
      if (!hasOverride && !isForDate) continue;

      const defaultUids = Array.from(
        new Set([
          ...extractUids(insp.inspectorUids),
          ...extractUids(insp.memberUids),
          ...extractUids(insp.members),
          ...(insp.assignedToUid ? [insp.assignedToUid] : []),
        ])
      );
      const isDone = String(insp.status || '').toLowerCase() === 'completed';
      pushIfAssigned(
        'inspections',
        'Inspection',
        insp.id,
        insp.id,
        insp.title || 'Inspection',
        insp.siteName || '',
        defaultUids,
        null,
        insp.status || null,
        isDone
      );
    }

    // 7. Meetings
    for (const m of meetings || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.meetings || {}, m.id);
      const isForDate = sameDate(m.date, targetDate);
      if (!hasOverride && !isForDate) continue;

      const defaultUids = Array.from(new Set([...extractUids(m.memberUids), ...extractUids(m.members)]));
      const mStatus = String(m.status || '').toLowerCase();
      const isDone = mStatus === 'completed' || mStatus === 'done';
      pushIfAssigned(
        'meetings',
        'Meeting',
        m.id,
        m.id,
        m.title || m.subject || 'Meeting',
        m.clientName || m.location || '',
        defaultUids,
        m.time || null,
        m.status || null,
        isDone
      );
    }

    // 8. Tickets
    for (const tk of tickets || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.tickets || {}, tk.id);
      const isForDate = sameDate(tk.scheduledDate, targetDate);
      if (!hasOverride && !isForDate) continue;

      const defaultUids = Array.from(
        new Set([
          ...extractUids(tk.memberUids),
          ...extractUids(tk.members),
          ...(tk.assignedToUid ? [tk.assignedToUid] : []),
        ])
      );
      const tkStatus = String(tk.status || '').toLowerCase();
      const isDone = tkStatus === 'resolved' || tkStatus === 'closed' || tkStatus === 'completed';
      pushIfAssigned(
        'tickets',
        'Ticket',
        tk.id,
        tk.id,
        tk.title || tk.subject || 'Support Ticket',
        tk.clientName || '',
        defaultUids,
        null,
        tk.status || null,
        isDone
      );
    }

    // 9. Duty at Office
    const officeUids = assignments?.officeDuty?.office || [];
    if (Array.isArray(officeUids) && officeUids.length > 0) {
      pushIfAssigned(
        'officeDuty',
        'Office Duty',
        'office',
        'office',
        'Duty at Office',
        'In-Office Technical / Admin Duty',
        [],
        null,
        'Scheduled',
        false
      );
    }

    // If the user has no assignments on a Public Holiday / Sunday, display the festive holiday greeting
    let finalOffDayNote = chosen.offDayNote || null;
    if (!dayStatus && items.length === 0) {
      const targetHoliday = holidayByDate.get(targetDate) || null;
      if (targetHoliday) {
        dayStatus = `🎉 ${targetHoliday.type}: ${targetHoliday.name}`;
        finalOffDayNote = buildHolidayGreeting(targetHoliday);
      } else if (isSundayDate(targetDate)) {
        dayStatus = '☀️ Sunday — Weekly Holiday';
        finalOffDayNote = buildHolidayGreeting(null);
      }
    }

    return NextResponse.json(
      {
        date: targetDate,
        isToday: targetDate === todayStr,
        dayStatus,
        offDayNote: finalOffDayNote,
        specialDay: todaySpecialDay,
        items,
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (error: any) {
    console.error('My daily schedule error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load daily schedule' }, { status: 500 });
  }
}
