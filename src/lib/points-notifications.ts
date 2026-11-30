import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { sendFcmPushToUser, extractTroubleshootingAssigneeUids } from '@/lib/fcm';

interface PointWeightsConfig {
  isEnabled: boolean;
  projectWork: number;
  troubleshooting: number;
  ppmVisit: number;
  inspection: number;
  generalTask: number;
  siteVisit: number;
  appUpdate: number;
  projectLead: number;
}

const DEFAULT_WEIGHTS: PointWeightsConfig = {
  isEnabled: true,
  projectWork: 10,
  troubleshooting: 15,
  ppmVisit: 12,
  inspection: 20,
  generalTask: 5,
  siteVisit: 10,
  appUpdate: 2,
  projectLead: 5,
};

async function getPointWeights(): Promise<PointWeightsConfig> {
  try {
    const doc = await DataService.getDoc('pointWeights', 'main');
    if (!doc) return DEFAULT_WEIGHTS;
    return {
      isEnabled: doc.isEnabled ?? true,
      projectWork: Number(doc.projectWork ?? DEFAULT_WEIGHTS.projectWork),
      troubleshooting: Number(doc.troubleshooting ?? DEFAULT_WEIGHTS.troubleshooting),
      ppmVisit: Number(doc.ppmVisit ?? DEFAULT_WEIGHTS.ppmVisit),
      inspection: Number(doc.inspection ?? DEFAULT_WEIGHTS.inspection),
      generalTask: Number(doc.generalTask ?? DEFAULT_WEIGHTS.generalTask),
      siteVisit: Number(doc.siteVisit ?? DEFAULT_WEIGHTS.siteVisit),
      appUpdate: Number(doc.appUpdate ?? DEFAULT_WEIGHTS.appUpdate),
      projectLead: Number(doc.projectLead ?? DEFAULT_WEIGHTS.projectLead),
    };
  } catch {
    return DEFAULT_WEIGHTS;
  }
}

function extractUids(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item : item?.uid || item?.userId || item?.id || ''))
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return extractUids(parsed);
    } catch {
      return raw.trim() ? [raw.trim()] : [];
    }
  }
  return [];
}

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

interface PointAward {
  points: number;
  reasons: string[];
  url: string;
}

async function dispatchPointAwards(awardsByUser: Map<string, PointAward>) {
  const entries = Array.from(awardsByUser.entries()).filter(([, award]) => award.points > 0);
  if (entries.length === 0) return;

  await Promise.all(
    entries.map(async ([userId, award]) => {
      const rounded = Math.round(award.points);
      if (rounded <= 0) return;

      const title = `Points Achieved! +${rounded} pts`;
      const reasonText = Array.from(new Set(award.reasons)).join(' & ');
      const body = `You earned +${rounded} point${rounded === 1 ? '' : 's'} for ${reasonText}.`;
      const url = award.url || '/profile';

      try {
        await db.appNotification.create({
          data: {
            userId,
            title,
            body,
            url,
            read: false,
          },
        });
      } catch (err: any) {
        console.warn('[Points] Failed to save AppNotification:', err?.message || err);
      }

      await sendFcmPushToUser(userId, title, body, url).catch(() => {});
    })
  );
}

function addAward(
  map: Map<string, PointAward>,
  userId: string | undefined | null,
  points: number,
  reason: string,
  url: string
) {
  if (!userId || typeof userId !== 'string' || !userId.trim() || points <= 0) return;
  const uid = userId.trim();
  const existing = map.get(uid);
  if (existing) {
    existing.points += points;
    existing.reasons.push(reason);
  } else {
    map.set(uid, { points, reasons: [reason], url });
  }
}

export function isPointsTrackedCollection(collection: string): boolean {
  const c = collection.toLowerCase();
  return [
    'troubleshooting',
    'troubleshootings',
    'projects',
    'project',
    'inspections',
    'inspection',
    'generaltasks',
    'general-tasks',
    'sitevisits',
    'site-visits',
    'amcs',
    'amc',
    'ppm-reports',
    'ppmreports',
  ].includes(c);
}

export async function notifyPointsAchievedOnCreate(collection: string, created: any) {
  if (!created || !isPointsTrackedCollection(collection)) return;
  const w = await getPointWeights();
  if (!w.isEnabled) return;

  const col = collection.toLowerCase();
  const awards = new Map<string, PointAward>();

  if ((col === 'troubleshooting' || col === 'troubleshootings') && String(created.status || '').toLowerCase() === 'resolved') {
    const label = `resolving troubleshooting "${created.title || 'Session'}"`;
    const url = created.id ? `/troubleshooting/${created.id}/edit` : '/troubleshooting';
    for (const uid of extractTroubleshootingAssigneeUids(created)) {
      addAward(awards, uid, w.troubleshooting, label, url);
    }
    if (created.updatedByUid || created.createdByUid) {
      addAward(awards, created.updatedByUid || created.createdByUid, w.appUpdate, `updating "${created.title || 'Troubleshooting'}"`, url);
    }
  } else if ((col === 'inspections' || col === 'inspection') && String(created.status || '').toLowerCase() === 'completed') {
    const label = `completing inspection "${created.title || 'Inspection'}"`;
    const url = created.id ? `/inspections/${created.id}` : '/inspections';
    const uids = new Set<string>([
      ...extractUids(created.inspectorUids),
      ...extractUids(created.assignedToUid),
    ]);
    for (const uid of uids) {
      addAward(awards, uid, w.inspection, label, url);
    }
    addAward(awards, created.updatedByUid || created.createdByUid, w.appUpdate, `updating inspection "${created.title || 'Inspection'}"`, url);
  } else if ((col === 'generaltasks' || col === 'general-tasks') && String(created.status || '').toLowerCase() === 'done') {
    const label = `completing task "${created.title || created.name || 'Task'}"`;
    const url = '/general-tasks';
    const uids = new Set<string>([
      ...extractUids(created.memberUids),
      ...extractUids(created.assistanceUids),
      ...extractUids(created.assignedToUid),
    ]);
    for (const uid of uids) {
      addAward(awards, uid, w.generalTask, label, url);
    }
    addAward(awards, created.updatedByUid || created.createdByUid, w.appUpdate, `updating task "${created.title || created.name || 'Task'}"`, url);
  } else if ((col === 'sitevisits' || col === 'site-visits') && String(created.status || '').toLowerCase() === 'completed') {
    const label = `completing site visit "${created.title || 'Site Visit'}"`;
    const url = '/site-visits';
    const uids = new Set<string>([
      ...extractUids(created.memberUids),
      ...extractUids(created.members),
    ]);
    for (const uid of uids) {
      addAward(awards, uid, w.siteVisit, label, url);
    }
  } else if (col === 'ppm-reports' || col === 'ppmreports') {
    const url = '/amc';
    addAward(awards, created.createdByUid, w.appUpdate, 'submitting a PPM report', url);
  }

  await dispatchPointAwards(awards);
}

export async function notifyPointsAchievedOnUpdate(collection: string, previous: any, updated: any) {
  if (!updated || !isPointsTrackedCollection(collection)) return;
  const w = await getPointWeights();
  if (!w.isEnabled) return;

  const col = collection.toLowerCase();
  const awards = new Map<string, PointAward>();

  // 1. Troubleshooting resolved
  if (col === 'troubleshooting' || col === 'troubleshootings') {
    const prevStatus = String(previous?.status || '').toLowerCase();
    const nextStatus = String(updated.status || '').toLowerCase();
    if (prevStatus !== 'resolved' && nextStatus === 'resolved') {
      const label = `resolving troubleshooting "${updated.title || 'Session'}"`;
      const url = updated.id ? `/troubleshooting/${updated.id}/edit` : '/troubleshooting';
      for (const uid of extractTroubleshootingAssigneeUids(updated)) {
        addAward(awards, uid, w.troubleshooting, label, url);
      }
      addAward(awards, updated.updatedByUid, w.appUpdate, `updating "${updated.title || 'Troubleshooting'}"`, url);
    }
  }

  // 2. Project work logs added
  else if (col === 'projects' || col === 'project') {
    const prevLogs = parseArray(previous?.groupWorkLogs);
    const nextLogs = parseArray(updated.groupWorkLogs);
    if (nextLogs.length > prevLogs.length) {
      const prevIds = new Set(prevLogs.map((l: any) => l?.id).filter(Boolean));
      const newLogs = nextLogs.filter((l: any, idx: number) =>
        l?.id ? !prevIds.has(l.id) : idx >= prevLogs.length
      );
      const members = parseArray(updated.members);
      const leadUids = new Set(
        members
          .filter((m: any) => String(m?.role || '').toLowerCase() === 'lead')
          .map((m: any) => m?.uid)
          .filter(Boolean)
      );
      const url = updated.id ? `/projects/${updated.id}` : '/projects';
      const projectName = updated.name || 'Project';

      // Track already-logged (uid, date) pairs so we don't double-award same-day project work
      const existingUserDates = new Set<string>();
      for (const log of prevLogs) {
        const d = String(log?.date || '');
        for (const u of parseArray(log?.users)) {
          if (u?.uid && d) existingUserDates.add(`${u.uid}::${d}`);
        }
      }

      for (const log of newLogs) {
        const d = String(log?.date || '');
        for (const u of parseArray(log?.users)) {
          const uid = u?.uid;
          if (!uid) continue;
          const key = `${uid}::${d}`;
          if (!existingUserDates.has(key)) {
            existingUserDates.add(key);
            const pts = w.projectWork + (leadUids.has(uid) ? w.projectLead : 0);
            addAward(awards, uid, pts, `logging work on "${projectName}"`, url);
          }
        }
        if (log?.createdByUid) {
          addAward(awards, log.createdByUid, w.appUpdate, `updating work log on "${projectName}"`, url);
        }
      }
    }
  }

  // 3. Inspection completed
  else if (col === 'inspections' || col === 'inspection') {
    const prevStatus = String(previous?.status || '').toLowerCase();
    const nextStatus = String(updated.status || '').toLowerCase();
    if (prevStatus !== 'completed' && nextStatus === 'completed') {
      const label = `completing inspection "${updated.title || 'Inspection'}"`;
      const url = updated.id ? `/inspections/${updated.id}` : '/inspections';
      const uids = new Set<string>([
        ...extractUids(updated.inspectorUids),
        ...extractUids(updated.assignedToUid),
      ]);
      for (const uid of uids) {
        addAward(awards, uid, w.inspection, label, url);
      }
      addAward(awards, updated.updatedByUid, w.appUpdate, `updating inspection "${updated.title || 'Inspection'}"`, url);
    }
  }

  // 4. General Task done
  else if (col === 'generaltasks' || col === 'general-tasks') {
    const prevStatus = String(previous?.status || '').toLowerCase();
    const nextStatus = String(updated.status || '').toLowerCase();
    if (prevStatus !== 'done' && nextStatus === 'done') {
      const label = `completing task "${updated.title || updated.name || 'Task'}"`;
      const url = '/general-tasks';
      const uids = new Set<string>([
        ...extractUids(updated.memberUids),
        ...extractUids(updated.assistanceUids),
        ...extractUids(updated.assignedToUid),
      ]);
      for (const uid of uids) {
        addAward(awards, uid, w.generalTask, label, url);
      }
      addAward(awards, updated.updatedByUid, w.appUpdate, `updating task "${updated.title || updated.name || 'Task'}"`, url);
    }
  }

  // 5. Site Visit completed
  else if (col === 'sitevisits' || col === 'site-visits') {
    const prevStatus = String(previous?.status || '').toLowerCase();
    const nextStatus = String(updated.status || '').toLowerCase();
    if (prevStatus !== 'completed' && nextStatus === 'completed') {
      const label = `completing site visit "${updated.title || 'Site Visit'}"`;
      const url = '/site-visits';
      const uids = new Set<string>([
        ...extractUids(updated.memberUids),
        ...extractUids(updated.members),
      ]);
      for (const uid of uids) {
        addAward(awards, uid, w.siteVisit, label, url);
      }
    }
  }

  // 6. AMC PPM Visit completed
  else if (col === 'amcs' || col === 'amc') {
    const prevVisits = parseArray(previous?.ppmVisits);
    const nextVisits = parseArray(updated.ppmVisits);
    const prevStatusById = new Map<string, string>();
    prevVisits.forEach((v: any, idx: number) => {
      prevStatusById.set(String(v?.id || idx), String(v?.status || '').toLowerCase());
    });

    const url = updated.id ? `/amc/${updated.id}` : '/amc';
    nextVisits.forEach((v: any, idx: number) => {
      const key = String(v?.id || idx);
      const prevStatus = prevStatusById.get(key) || '';
      const nextStatus = String(v?.status || '').toLowerCase();
      if (prevStatus !== 'completed' && nextStatus === 'completed') {
        const uids = new Set<string>([
          ...extractUids(v?.technicianUids),
          ...extractUids(v?.members),
        ]);
        const visitName = v?.title || updated.clientName || 'PPM Visit';
        for (const uid of uids) {
          addAward(awards, uid, w.ppmVisit, `completing PPM visit "${visitName}"`, url);
        }
      }
    });
  }

  await dispatchPointAwards(awards);
}
