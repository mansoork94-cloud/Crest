import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { sendFcmPushToUser } from '@/lib/fcm';
import { listPublicHolidays } from '@/lib/holidays';

function isSundayDate(dateStr: string): boolean {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return false;
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay() === 0;
}

function holidayGreeting(name: string, note?: string): string {
  const lower = name.toLowerCase();
  let msg = `🎉 Happy ${name}! Wishing you a relaxing and wonderful holiday!`;
  if (lower.includes('eid')) msg = `🌙 Eid Mubarak! Wishing you and your family joy, peace, and blessings on ${name}.`;
  else if (lower.includes('national day')) msg = `🇦🇪 Happy ${name}! Wishing you a proud and joyful holiday with your loved ones.`;
  else if (lower.includes('new year')) msg = `✨ Happy ${name}! Wishing you a wonderful and successful year ahead.`;
  else if (lower.includes('christmas')) msg = `🎄 Merry Christmas! Wishing you warmth, peace, and happiness.`;
  else if (lower.includes('diwali') || lower.includes('deepavali')) msg = `🪔 Happy Diwali! Wishing you light, happiness, and prosperity.`;
  else if (lower.includes('ramadan')) msg = `🌙 Ramadan Kareem! Wishing you peace and blessings.`;
  return note?.trim() ? `${msg} • ${note.trim()}` : msg;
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

function sameDate(val: any, targetDate: string): boolean {
  if (!val || typeof val !== 'string') return false;
  return val.trim().startsWith(targetDate);
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawDate = typeof body?.date === 'string' ? body.date.trim().slice(0, 10) : '';
    if (!rawDate) {
      return NextResponse.json({ error: 'Schedule date is required.' }, { status: 400 });
    }

    const [
      schedule,
      users,
      projects,
      troubleshootings,
      generalTasks,
      amcs,
      siteVisits,
      inspections,
      meetings,
      tickets,
      approvedLeaves,
      holidays,
    ] = await Promise.all([
      DataService.getScheduleById(rawDate).catch(() => null),
      DataService.getCollection('users').catch(() => []),
      DataService.getCollection('projects').catch(() => []),
      DataService.getCollection('troubleshooting').catch(() => []),
      DataService.getCollection('generalTasks').catch(() => []),
      DataService.getCollection('amcs').catch(() => []),
      DataService.getCollection('siteVisits').catch(() => []),
      DataService.getCollection('inspections').catch(() => []),
      DataService.getCollection('meetings').catch(() => []),
      DataService.getCollection('tickets').catch(() => []),
      db.leaveRequest.findMany({ where: { status: 'Approved' } }).catch(() => []),
      listPublicHolidays().catch(() => []),
    ]);

    const holidayForDate = (holidays || []).find((h) => h.date === rawDate) || null;

    const approvedLeaveByUser = new Map<string, { type: string; reason: string }>();
    for (const lv of approvedLeaves || []) {
      const s = String(lv.startDate || '').slice(0, 10);
      const e = String(lv.endDate || s).slice(0, 10);
      const rt = String(lv.requestType || 'Leave').toLowerCase();
      if (!s || rawDate < s || rawDate > e) continue;
      if (!rt.includes('leave') && !rt.includes('lieu') && !rt.includes('off')) continue;
      if (lv.userId) {
        approvedLeaveByUser.set(lv.userId, {
          type: lv.requestType || 'Approved Leave',
          reason: lv.reason || '',
        });
      }
    }

    const activeUsers = (users || []).filter(
      (u: any) =>
        (u.id || u.uid) &&
        String(u.status || '').toLowerCase() === 'active' &&
        String(u.role || '').toLowerCase() !== 'client'
    );

    if (activeUsers.length === 0) {
      return NextResponse.json({ success: true, date: rawDate, notifiedCount: 0 });
    }

    const assignments = parseJson<Record<string, Record<string, string[]>>>(schedule?.assignments, {});
    const times = parseJson<Record<string, Record<string, string>>>(schedule?.times, {});
    const offDayUids = parseJson<string[]>(schedule?.offDayUids, []);
    const dayInLieuUids = parseJson<string[]>(schedule?.dayInLieuUids, []);
    const restDaySwapUids = parseJson<string[]>(schedule?.restDaySwapUids, []);
    const offDayNote = schedule?.offDayNote ? String(schedule.offDayNote).trim() : '';

    // Map userId -> array of short assignment labels for rawDate
    const userItemsMap = new Map<string, string[]>();
    const userSeenKeys = new Map<string, Set<string>>();

    const recordAssignment = (
      categoryKey: string,
      id: string,
      label: string,
      defaultUids: string[],
      fallbackTime?: string | null
    ) => {
      const catOverrideMap = assignments?.[categoryKey] || {};
      const hasOverride = Object.prototype.hasOwnProperty.call(catOverrideMap, id);
      const effectiveUids = hasOverride
        ? (Array.isArray(catOverrideMap[id]) ? catOverrideMap[id] : [])
        : defaultUids;

      const timeStr = times?.[categoryKey]?.[id] || fallbackTime || '';
      const entryText = timeStr ? `${label} (${timeStr})` : label;
      const dedupeKey = `${categoryKey}::${id}`;

      for (const uid of new Set(effectiveUids)) {
        if (!uid) continue;
        let seen = userSeenKeys.get(uid);
        if (!seen) {
          seen = new Set();
          userSeenKeys.set(uid, seen);
        }
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const list = userItemsMap.get(uid) || [];
        list.push(entryText);
        userItemsMap.set(uid, list);
      }
    };

    // 1. Projects & Multi-Site Projects — ONLY notify when explicitly assigned on this day's schedule
    for (const p of projects || []) {
      const hasExplicitOverride = Object.prototype.hasOwnProperty.call(assignments?.projects || {}, p.id);
      if (hasExplicitOverride) {
        recordAssignment('projects', p.id, p.name || 'Project', []);
      }

      const sites = parseJson<any[]>(p.projectSites, []);
      for (const site of sites) {
        if (!site?.id) continue;
        const hasSiteOverride = Object.prototype.hasOwnProperty.call(assignments?.projectSites || {}, site.id);
        if (hasSiteOverride) {
          recordAssignment('projectSites', site.id, `${p.name || 'Project'} - ${site.name || 'Site'}`, []);
        }
      }
    }

    // 2. Troubleshootings
    for (const ts of troubleshootings || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.troubleshootings || {}, ts.id);
      const isForDate = sameDate(ts.sessionDate, rawDate) || sameDate(ts.date, rawDate);
      const isOpen = !['resolved', 'cancelled'].includes(String(ts.status || '').toLowerCase());
      if (!hasOverride && !(isForDate && isOpen)) continue;
      const defaultUids = Array.from(
        new Set([
          ...extractUids(ts.memberUids),
          ...extractUids(ts.members),
          ...extractUids(ts.assistanceUids),
          ...(ts.assistanceUid ? [ts.assistanceUid] : []),
        ])
      );
      recordAssignment('troubleshootings', ts.id, ts.title || 'Troubleshooting', defaultUids);
    }

    // 3. General Tasks
    for (const gt of generalTasks || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.generalTasks || {}, gt.id);
      const isForDate = sameDate(gt.taskDate, rawDate) || sameDate(gt.dueDate, rawDate);
      const isOpen = !['done', 'cancelled'].includes(String(gt.status || '').toLowerCase());
      if (!hasOverride && !(isForDate && isOpen)) continue;
      const defaultUids = Array.from(
        new Set([
          ...extractUids(gt.memberUids),
          ...extractUids(gt.members),
          ...extractUids(gt.assistanceUids),
          ...extractUids(gt.assistance),
          ...(gt.assignedToUid ? [gt.assignedToUid] : []),
        ])
      );
      recordAssignment('generalTasks', gt.id, gt.title || gt.name || 'General Task', defaultUids, gt.timeIn);
    }

    // 4. AMC PPM Visits
    for (const amc of amcs || []) {
      const visits = parseJson<any[]>(amc.ppmVisits, []);
      for (const v of visits) {
        if (!v?.id) continue;
        const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.ppmVisits || {}, v.id);
        const isForDate = sameDate(v.scheduledDate, rawDate);
        if (!hasOverride && !isForDate) continue;
        const defaultUids = Array.from(new Set([...extractUids(v.members), ...extractUids(v.technicianUids)]));
        recordAssignment('ppmVisits', v.id, `PPM: ${amc.name || 'AMC'}`, defaultUids);
      }
    }

    // 5. Site Visits
    for (const sv of siteVisits || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.siteVisits || {}, sv.id);
      const isForDate = sameDate(sv.date, rawDate);
      if (!hasOverride && !isForDate) continue;
      const defaultUids = Array.from(new Set([...extractUids(sv.memberUids), ...extractUids(sv.members)]));
      recordAssignment('siteVisits', sv.id, sv.title || 'Site Visit', defaultUids, sv.time);
    }

    // 6. Inspections
    for (const insp of inspections || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.inspections || {}, insp.id);
      const isForDate = sameDate(insp.date, rawDate);
      if (!hasOverride && !isForDate) continue;
      const defaultUids = Array.from(
        new Set([
          ...extractUids(insp.inspectorUids),
          ...extractUids(insp.memberUids),
          ...extractUids(insp.members),
          ...(insp.assignedToUid ? [insp.assignedToUid] : []),
        ])
      );
      recordAssignment('inspections', insp.id, insp.title || insp.siteName || 'Inspection', defaultUids);
    }

    // 7. Meetings
    for (const m of meetings || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.meetings || {}, m.id);
      const isForDate = sameDate(m.date, rawDate);
      if (!hasOverride && !isForDate) continue;
      const defaultUids = Array.from(new Set([...extractUids(m.memberUids), ...extractUids(m.members)]));
      recordAssignment('meetings', m.id, m.title || m.subject || 'Meeting', defaultUids, m.time);
    }

    // 8. Tickets
    for (const tk of tickets || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.tickets || {}, tk.id);
      const isForDate = sameDate(tk.scheduledDate, rawDate);
      if (!hasOverride && !isForDate) continue;
      const defaultUids = Array.from(
        new Set([
          ...extractUids(tk.memberUids),
          ...extractUids(tk.members),
          ...(tk.assignedToUid ? [tk.assignedToUid] : []),
        ])
      );
      recordAssignment('tickets', tk.id, tk.title || tk.subject || 'Ticket', defaultUids);
    }

    // 9. Duty at Office
    if (Array.isArray(assignments?.officeDuty?.office) && assignments.officeDuty.office.length > 0) {
      recordAssignment('officeDuty', 'office', 'Duty at Office', []);
    }

    const title = `Daily Schedule Ready (${rawDate})`;
    const url = `/schedule/report?date=${rawDate}`;

    let notifiedCount = 0;

    await Promise.all(
      activeUsers.map(async (u: any) => {
        const uid = u.id || u.uid;
        if (!uid) return;

        let dayStatus: string | null = null;
        let leaveNote: string = offDayNote;
        const approvedLeave = approvedLeaveByUser.get(uid);
        if (approvedLeave) {
          dayStatus = approvedLeave.type;
          if (approvedLeave.reason) leaveNote = approvedLeave.reason;
        } else if (offDayUids.includes(uid)) dayStatus = 'Off Day';
        else if (dayInLieuUids.includes(uid)) dayStatus = 'Day in Lieu';
        else if (restDaySwapUids.includes(uid)) dayStatus = 'Rest Day Swap';

        const myItems = userItemsMap.get(uid) || [];

        let userTitle = title;
        let bodyText: string;
        if (dayStatus) {
          bodyText = `You are on ${dayStatus} for ${rawDate}.${leaveNote ? ` ${leaveNote}` : ''}`;
        } else if (myItems.length > 0) {
          const preview = myItems.slice(0, 2).join(', ');
          const extra = myItems.length > 2 ? ` +${myItems.length - 2} more` : '';
          bodyText = `You have ${myItems.length} assignment${myItems.length > 1 ? 's' : ''} for ${rawDate}: ${preview}${extra}.`;
        } else if (holidayForDate) {
          userTitle = `🎉 ${holidayForDate.type}: ${holidayForDate.name} (${rawDate})`;
          bodyText = holidayGreeting(holidayForDate.name, holidayForDate.note);
        } else if (isSundayDate(rawDate)) {
          userTitle = `☀️ Sunday — Weekly Holiday (${rawDate})`;
          bodyText = '☀️ Happy Sunday! Enjoy your well-deserved weekly rest day.';
        } else {
          bodyText = `The daily schedule for ${rawDate} has been finalized. Tap to view the schedule.`;
        }

        try {
          await db.appNotification.create({
            data: {
              userId: uid,
              title: userTitle,
              body: bodyText,
              url,
              read: false,
            },
          });
          notifiedCount++;
        } catch (err: any) {
          console.warn('[ScheduleNotify] Failed to save AppNotification:', err?.message || err);
        }

        await sendFcmPushToUser(uid, userTitle, bodyText, url).catch(() => {});
      })
    );

    DataService.invalidateCache('appNotifications');

    return NextResponse.json({
      success: true,
      date: rawDate,
      notifiedCount,
    });
  } catch (error: any) {
    console.error('Daily schedule notify error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to notify users about daily schedule.' },
      { status: 500 }
    );
  }
}
