import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { startOfMonth, endOfDay, startOfDay, isWithinInterval } from 'date-fns';
import { verifySessionToken } from '@/lib/auth';
import { DataService } from '@/services/data-service';

function parseArray(raw: any): any[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function safeDate(val: any): Date | null {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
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

    const targetUserId = payload.uid;

    const [
      weights,
      projects,
      troubleshootings,
      amcs,
      generalTasks,
      inspections,
      siteVisits,
      ppmReports,
    ] = await Promise.all([
      DataService.getDoc('pointWeights', 'main').catch(() => null),
      DataService.getCollection('projects').catch(() => []),
      DataService.getCollection('troubleshooting').catch(() => []),
      DataService.getCollection('amcs').catch(() => []),
      DataService.getCollection('generalTasks').catch(() => []),
      DataService.getCollection('inspections').catch(() => []),
      DataService.getCollection('siteVisits').catch(() => []),
      DataService.getCollection('ppm-reports').catch(() => []),
    ]);

    const isEnabled = weights?.isEnabled ?? true;
    if (!isEnabled) {
      return NextResponse.json({ isEnabled: false, overallPoints: 0, monthlyPoints: 0 });
    }

    const now = new Date();
    const rawCalcStart = weights?.calculationStartDate ? String(weights.calculationStartDate) : '';
    const startCalc = safeDate(rawCalcStart);
    const effectiveStart = startCalc
      ? rawCalcStart.includes('T')
        ? startCalc
        : startOfDay(startCalc)
      : null;

    if (effectiveStart && effectiveStart > endOfDay(now)) {
      return NextResponse.json({ isEnabled: true, overallPoints: 0, monthlyPoints: 0 });
    }

    const monthStart = startOfMonth(now);
    const effectiveMonthStart = effectiveStart && effectiveStart > monthStart ? effectiveStart : monthStart;
    const monthRange = { start: effectiveMonthStart, end: endOfDay(now) };
    const overallRange = effectiveStart ? { start: effectiveStart, end: endOfDay(now) } : null;

    const w = {
      projectWork: Number(weights?.projectWork ?? 10),
      troubleshooting: Number(weights?.troubleshooting ?? 15),
      ppmVisit: Number(weights?.ppmVisit ?? 12),
      inspection: Number(weights?.inspection ?? 20),
      generalTask: Number(weights?.generalTask ?? 5),
      siteVisit: Number(weights?.siteVisit ?? 10),
      appUpdate: Number(weights?.appUpdate ?? 2),
      projectLead: Number(weights?.projectLead ?? 5),
    };

    let overallPoints = 0;
    let monthlyPoints = 0;

    // 1. Projects
    for (const p of projects || []) {
      const overallUniqueDates = new Set<string>();
      const monthlyUniqueDates = new Set<string>();
      const members = parseArray(p.members);
      const isLead = members.find((m: any) => m?.uid === targetUserId)?.role === 'lead';
      const dailyRate = w.projectWork + (isLead ? w.projectLead : 0);

      for (const log of parseArray(p.groupWorkLogs)) {
        const logDate = safeDate(log?.date);
        if (!logDate) continue;
        const users = parseArray(log?.users);
        if (users.some((u: any) => u?.uid === targetUserId || u?.id === targetUserId)) {
          if (isWithinInterval(logDate, monthRange)) monthlyUniqueDates.add(String(log.date));
          if (!overallRange || isWithinInterval(logDate, overallRange)) overallUniqueDates.add(String(log.date));
        }
        if (log?.createdByUid === targetUserId) {
          if (isWithinInterval(logDate, monthRange)) monthlyPoints += w.appUpdate;
          if (!overallRange || isWithinInterval(logDate, overallRange)) overallPoints += w.appUpdate;
        }
      }
      overallPoints += overallUniqueDates.size * dailyRate;
      monthlyPoints += monthlyUniqueDates.size * dailyRate;
    }

    // 2. Troubleshooting
    for (const ts of troubleshootings || []) {
      if (String(ts?.status || '').toLowerCase() === 'resolved') {
        const tsDate = safeDate(ts.date || ts.sessionDate);
        const updateDate = safeDate(ts.updatedAt);
        const memberUids = parseArray(ts.memberUids);
        const memberObjUids = parseArray(ts.members).map((m: any) => m?.uid).filter(Boolean);
        const assistanceUids = parseArray(ts.assistanceUids);
        const isAssigned =
          memberUids.includes(targetUserId) ||
          memberObjUids.includes(targetUserId) ||
          assistanceUids.includes(targetUserId) ||
          ts.assistanceUid === targetUserId;

        if (tsDate && isAssigned) {
          if (isWithinInterval(tsDate, monthRange)) monthlyPoints += w.troubleshooting;
          if (!overallRange || isWithinInterval(tsDate, overallRange)) overallPoints += w.troubleshooting;
        }
        if (updateDate && ts.updatedByUid === targetUserId) {
          if (isWithinInterval(updateDate, monthRange)) monthlyPoints += w.appUpdate;
          if (!overallRange || isWithinInterval(updateDate, overallRange)) overallPoints += w.appUpdate;
        }
      }
    }

    // 3. AMC PPM Visits
    for (const amc of amcs || []) {
      for (const v of parseArray(amc?.ppmVisits)) {
        const visitDate = safeDate(v?.scheduledDate || v?.completedAt);
        const vMembers = parseArray(v?.members);
        const techUids = parseArray(v?.technicianUids);
        const isAssigned = vMembers.some((m: any) => m?.uid === targetUserId) || techUids.includes(targetUserId);
        if (String(v?.status || '').toLowerCase() === 'completed' && isAssigned && visitDate) {
          if (isWithinInterval(visitDate, monthRange)) monthlyPoints += w.ppmVisit;
          if (!overallRange || isWithinInterval(visitDate, overallRange)) overallPoints += w.ppmVisit;
        }
      }
    }

    // 4. PPM Reports
    for (const r of ppmReports || []) {
      const rDate = safeDate(r?.createdAt);
      if (rDate && r?.createdByUid === targetUserId) {
        if (isWithinInterval(rDate, monthRange)) monthlyPoints += w.appUpdate;
        if (!overallRange || isWithinInterval(rDate, overallRange)) overallPoints += w.appUpdate;
      }
    }

    // 5. General Tasks
    for (const gt of generalTasks || []) {
      const gtDate = safeDate(gt?.dueDate);
      if (!gtDate) continue;
      const memberUids = parseArray(gt.memberUids);
      const assistanceUids = parseArray(gt.assistanceUids);
      const isAssigned =
        memberUids.includes(targetUserId) ||
        assistanceUids.includes(targetUserId) ||
        gt.assignedToUid === targetUserId;
      if (String(gt?.status || '').toLowerCase() === 'done' && isAssigned) {
        if (isWithinInterval(gtDate, monthRange)) monthlyPoints += w.generalTask;
        if (!overallRange || isWithinInterval(gtDate, overallRange)) overallPoints += w.generalTask;
      }
      if (gt?.updatedByUid === targetUserId) {
        const updateDate = safeDate(gt.updatedAt) || gtDate;
        if (isWithinInterval(updateDate, monthRange)) monthlyPoints += w.appUpdate;
        if (!overallRange || isWithinInterval(updateDate, overallRange)) overallPoints += w.appUpdate;
      }
    }

    // 6. Inspections
    for (const insp of inspections || []) {
      const iDate = safeDate(insp?.date);
      const updateDate = safeDate(insp?.updatedAt);
      const inspectorUids = parseArray(insp?.inspectorUids);
      const isAssigned = inspectorUids.includes(targetUserId) || insp?.assignedToUid === targetUserId;
      if (String(insp?.status || '').toLowerCase() === 'completed' && isAssigned && iDate) {
        if (isWithinInterval(iDate, monthRange)) monthlyPoints += w.inspection;
        if (!overallRange || isWithinInterval(iDate, overallRange)) overallPoints += w.inspection;
      }
      if (updateDate && insp?.updatedByUid === targetUserId) {
        if (isWithinInterval(updateDate, monthRange)) monthlyPoints += w.appUpdate;
        if (!overallRange || isWithinInterval(updateDate, overallRange)) overallPoints += w.appUpdate;
      }
    }

    // 7. Site Visits
    for (const v of siteVisits || []) {
      const vDate = safeDate(v?.date);
      const memberUids = parseArray(v?.memberUids);
      const memberObjUids = parseArray(v?.members).map((m: any) => m?.uid).filter(Boolean);
      const isAssigned = memberUids.includes(targetUserId) || memberObjUids.includes(targetUserId);
      if (String(v?.status || '').toLowerCase() === 'completed' && isAssigned && vDate) {
        if (isWithinInterval(vDate, monthRange)) monthlyPoints += w.siteVisit;
        if (!overallRange || isWithinInterval(vDate, overallRange)) overallPoints += w.siteVisit;
      }
    }

    return NextResponse.json({
      isEnabled: true,
      overallPoints: Math.round(overallPoints),
      monthlyPoints: Math.round(monthlyPoints),
    });
  } catch (error: any) {
    console.error('Points calculation error:', error);
    return NextResponse.json({ error: error.message || 'Failed to compute points' }, { status: 500 });
  }
}
