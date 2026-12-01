import { db } from '@/lib/db';
import { sendFcmPushToUser, extractTroubleshootingAssigneeUids } from '@/lib/fcm';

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

async function dispatchNotifications(
  targetUserIds: string[],
  title: string,
  body: string,
  url: string
) {
  const uniqueUids = Array.from(new Set(targetUserIds.filter((u) => typeof u === 'string' && u.trim().length > 0)));
  if (uniqueUids.length === 0) return;

  await Promise.all(
    uniqueUids.map(async (userId) => {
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
        console.warn('[AssignmentNotifications] Failed to save AppNotification:', err?.message || err);
      }

      await sendFcmPushToUser(userId, title, body, url).catch(() => {});
    })
  );
}

export function isAssignmentTrackedCollection(collection: string): boolean {
  const c = collection.toLowerCase();
  return [
    'troubleshooting',
    'troubleshootings',
    'projects',
    'project',
    'generaltasks',
    'general-tasks',
    'sitevisits',
    'site-visits',
    'inspections',
    'inspection',
    'amcs',
    'amc',
  ].includes(c);
}

function extractAssigneesForCollection(collection: string, record: any): string[] {
  if (!record) return [];
  const col = collection.toLowerCase();

  if (col === 'troubleshooting' || col === 'troubleshootings') {
    return extractTroubleshootingAssigneeUids(record);
  }

  if (col === 'projects' || col === 'project') {
    const uids = new Set<string>([
      ...extractUids(record.memberUids),
      ...extractUids(record.members),
    ]);
    for (const site of parseArray(record.projectSites)) {
      for (const uid of extractUids(site?.memberUids)) uids.add(uid);
      for (const uid of extractUids(site?.members)) uids.add(uid);
    }
    return Array.from(uids);
  }

  if (col === 'generaltasks' || col === 'general-tasks') {
    const uids = new Set<string>([
      ...extractUids(record.memberUids),
      ...extractUids(record.members),
      ...extractUids(record.assistanceUids),
      ...extractUids(record.assistance),
      ...extractUids(record.assignedToUid),
    ]);
    return Array.from(uids);
  }

  if (col === 'sitevisits' || col === 'site-visits') {
    const uids = new Set<string>([
      ...extractUids(record.memberUids),
      ...extractUids(record.members),
      ...extractUids(record.assignedToUid),
    ]);
    return Array.from(uids);
  }

  if (col === 'inspections' || col === 'inspection') {
    const uids = new Set<string>([
      ...extractUids(record.inspectorUids),
      ...extractUids(record.memberUids),
      ...extractUids(record.members),
      ...extractUids(record.assignedToUid),
    ]);
    return Array.from(uids);
  }

  return [];
}

function buildMessage(
  collection: string,
  record: any,
  isUpdate: boolean
): { title: string; body: string; url: string } {
  const col = collection.toLowerCase();

  if (col === 'troubleshooting' || col === 'troubleshootings') {
    const title = isUpdate ? 'Assigned to Troubleshooting' : 'New Troubleshooting Assigned';
    const clientPart = record.clientName ? ` • ${record.clientName}` : '';
    const typePart = record.supportType ? ` (${record.supportType})` : '';
    const datePart = record.sessionDate || record.date ? ` on ${record.sessionDate || record.date}` : '';
    const body = `${record.title || 'Troubleshooting Session'}${clientPart}${typePart}${datePart}`;
    const url = record.id ? `/troubleshooting/${record.id}/edit` : '/troubleshooting';
    return { title, body, url };
  }

  if (col === 'projects' || col === 'project') {
    const title = isUpdate ? 'Assigned to Project' : 'New Project Assigned';
    const clientPart = record.clientName ? ` • ${record.clientName}` : '';
    const catPart = record.category ? ` (${record.category})` : '';
    const body = `${record.name || 'Project'}${clientPart}${catPart}`;
    const url = record.id ? `/projects/${record.id}` : '/projects';
    return { title, body, url };
  }

  if (col === 'generaltasks' || col === 'general-tasks') {
    const title = isUpdate ? 'Assigned to General Task' : 'New General Task Assigned';
    const clientPart = record.clientName ? ` • ${record.clientName}` : '';
    const duePart = record.dueDate || record.taskDate ? ` (Due ${record.dueDate || record.taskDate})` : '';
    const body = `${record.title || record.name || 'General Task'}${clientPart}${duePart}`;
    const url = record.id ? `/general-tasks/${record.id}` : '/general-tasks';
    return { title, body, url };
  }

  if (col === 'sitevisits' || col === 'site-visits') {
    const title = isUpdate ? 'Assigned to Site Visit' : 'New Site Visit Assigned';
    const clientPart = record.clientName ? ` • ${record.clientName}` : '';
    const datePart = record.date ? ` on ${record.date}` : '';
    const body = `${record.title || 'Site Visit'}${clientPart}${datePart}`;
    const url = record.id ? `/site-visits/${record.id}` : '/site-visits';
    return { title, body, url };
  }

  if (col === 'inspections' || col === 'inspection') {
    const title = isUpdate ? 'Assigned to Inspection' : 'New Inspection Assigned';
    const sitePart = record.siteName ? ` • ${record.siteName}` : '';
    const datePart = record.date ? ` on ${record.date}` : '';
    const body = `${record.title || 'Inspection'}${sitePart}${datePart}`;
    const url = record.id ? `/inspections/${record.id}` : '/inspections';
    return { title, body, url };
  }

  return {
    title: isUpdate ? 'New Assignment' : 'New Entry Assigned',
    body: record.title || record.name || 'You have been assigned to a new entry.',
    url: '/',
  };
}

function filterCreatorOnCreate(allAssignees: string[], creatorUid?: string | null): string[] {
  if (!creatorUid) return allAssignees;
  const nonCreators = allAssignees.filter((uid) => uid !== creatorUid);
  return nonCreators.length > 0 ? nonCreators : allAssignees;
}

export async function notifyAssignmentsOnCreate(collection: string, created: any) {
  if (!created || !isAssignmentTrackedCollection(collection)) return;
  const col = collection.toLowerCase();

  // Special handling for AMC / PPM visits
  if (col === 'amcs' || col === 'amc') {
    const visits = parseArray(created.ppmVisits);
    const notifiedInVisits = new Set<string>();
    for (let idx = 0; idx < visits.length; idx++) {
      const v = visits[idx];
      const visitUids = Array.from(
        new Set<string>([...extractUids(v?.members), ...extractUids(v?.technicianUids)])
      );
      if (visitUids.length === 0) continue;
      visitUids.forEach((u) => notifiedInVisits.add(u));
      const clientPart = created.clientName ? ` • ${created.clientName}` : '';
      const datePart = v?.scheduledDate ? ` on ${v.scheduledDate}` : '';
      const body = `${created.name || 'AMC'}${clientPart}${datePart}`;
      const url = created.id ? `/amc/${created.id}/ppm/${v?.id || idx}` : '/ppm';
      await dispatchNotifications(visitUids, 'New PPM Visit Assigned', body, url);
    }

    const amcLevelUids = extractUids(created.memberUids).filter((u) => !notifiedInVisits.has(u));
    if (amcLevelUids.length > 0) {
      const targetUids = filterCreatorOnCreate(amcLevelUids, created.createdByUid);
      const clientPart = created.clientName ? ` • ${created.clientName}` : '';
      const body = `${created.name || 'AMC Contract'}${clientPart}`;
      const url = created.id ? `/amc/${created.id}/ppm` : '/ppm';
      await dispatchNotifications(targetUids, 'New PPM / AMC Assigned', body, url);
    }
    return;
  }

  const allAssignees = extractAssigneesForCollection(collection, created);
  if (allAssignees.length === 0) return;

  const targetUids = filterCreatorOnCreate(allAssignees, created.createdByUid);
  const { title, body, url } = buildMessage(collection, created, false);
  await dispatchNotifications(targetUids, title, body, url);
}

export async function notifyAssignmentsOnUpdate(collection: string, previous: any, updated: any) {
  if (!updated || !isAssignmentTrackedCollection(collection)) return;
  const col = collection.toLowerCase();

  // Special handling for AMC / PPM visits
  if (col === 'amcs' || col === 'amc') {
    const prevVisits = parseArray(previous?.ppmVisits);
    const nextVisits = parseArray(updated.ppmVisits);

    const prevVisitUidsById = new Map<string, Set<string>>();
    prevVisits.forEach((v: any, idx: number) => {
      const key = String(v?.id || idx);
      prevVisitUidsById.set(
        key,
        new Set<string>([...extractUids(v?.members), ...extractUids(v?.technicianUids)])
      );
    });

    for (let idx = 0; idx < nextVisits.length; idx++) {
      const v = nextVisits[idx];
      const key = String(v?.id || idx);
      const prevSet = prevVisitUidsById.get(key) || new Set<string>();
      const nextUids = Array.from(
        new Set<string>([...extractUids(v?.members), ...extractUids(v?.technicianUids)])
      );
      const newlyAssigned = nextUids.filter((u) => !prevSet.has(u));
      if (newlyAssigned.length > 0) {
        const clientPart = updated.clientName ? ` • ${updated.clientName}` : '';
        const datePart = v?.scheduledDate ? ` on ${v.scheduledDate}` : '';
        const body = `${updated.name || 'AMC'}${clientPart}${datePart}`;
        const url = updated.id ? `/amc/${updated.id}/ppm/${v?.id || idx}` : '/ppm';
        await dispatchNotifications(newlyAssigned, 'Assigned to PPM Visit', body, url);
      }
    }
    return;
  }

  const prevSet = new Set(extractAssigneesForCollection(collection, previous));
  const nextAssignees = extractAssigneesForCollection(collection, updated);
  const newlyAssigned = nextAssignees.filter((uid) => !prevSet.has(uid));
  if (newlyAssigned.length === 0) return;

  const { title, body, url } = buildMessage(collection, updated, true);
  await dispatchNotifications(newlyAssigned, title, body, url);
}
