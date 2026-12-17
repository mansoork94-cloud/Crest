import { cookies } from 'next/headers';
import { db } from '@/lib/db';
import { verifySessionToken } from '@/lib/auth';
import { sendFcmPushToUser } from '@/lib/fcm';
import { DataService } from '@/services/data-service';
import { getRoleModulePermission, mergeWithDefaultMatrix } from '@/lib/permissions';
import { publishRealtimeEvent } from '@/lib/realtime-bus';
import { shouldSendNotificationToUser } from '@/lib/user-notification-prefs';

const IGNORED_COLLECTIONS = new Set([
  'appnotifications',
  'appnotification',
  'notifications',
  'users',
  'userprofiles',
  'systemsettings',
  'companyprofile',
  'companyprofiles',
  'pointweights',
  'pointweight',
  'pointtransactions',
  'pointtransaction',
  'dailypoints',
  'userpoints',
  'fcmtokens',
  'sessions',
]);

function isAdminOrManagerRole(role?: string | null): boolean {
  const r = String(role || '').trim().toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'manager';
}

export function isUserUpdateNotifiableCollection(collection: string): boolean {
  const key = collection.toLowerCase().replace(/[-_\s]/g, '');
  return Boolean(key) && !IGNORED_COLLECTIONS.has(key);
}

async function getRequestActor(fallbackUid?: string | null) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crest_session')?.value;
    if (token) {
      const payload = await verifySessionToken(token);
      if (payload?.uid) {
        let user = await db.user.findUnique({
          where: { id: payload.uid },
          select: { id: true, email: true, displayName: true, role: true, status: true },
        });
        if (!user && payload.email) {
          user = await db.user.findUnique({
            where: { email: payload.email },
            select: { id: true, email: true, displayName: true, role: true, status: true },
          });
        }
        if (user && user.status !== 'inactive' && user.status !== 'disabled') return user;
      }
    }

    if (fallbackUid && typeof fallbackUid === 'string' && fallbackUid.trim()) {
      const user = await db.user.findUnique({
        where: { id: fallbackUid.trim() },
        select: { id: true, email: true, displayName: true, role: true, status: true },
      });
      if (user && user.status !== 'inactive' && user.status !== 'disabled') return user;
    }
    return null;
  } catch {
    return null;
  }
}

function getModuleMeta(collection: string, recordId?: string): { label: string; url: string } {
  const key = collection.toLowerCase().replace(/[-_\s]/g, '');
  const id = recordId ? String(recordId) : '';

  switch (key) {
    case 'projects':
    case 'project':
      return { label: 'Project', url: id ? `/projects/${id}` : '/projects' };
    case 'inspections':
    case 'inspection':
      return { label: 'Inspection', url: id ? `/inspection/${id}/edit` : '/inspection' };
    case 'sitevisits':
    case 'sitevisit':
      return { label: 'Site Visit', url: id ? `/site-visit/${id}/edit` : '/site-visit' };
    case 'troubleshooting':
    case 'troubleshootings':
      return { label: 'Troubleshooting', url: id ? `/troubleshooting/${id}/edit` : '/troubleshooting' };
    case 'generaltasks':
    case 'generaltask':
      return { label: 'General Task', url: id ? `/general-tasks/${id}` : '/general-tasks' };
    case 'amcs':
    case 'amc':
      return { label: 'AMC / PPM', url: id ? `/amc/${id}` : '/amc' };
    case 'ppmreports':
    case 'ppmreport':
      return { label: 'PPM Report', url: '/amc' };
    case 'generaltools':
    case 'generaltool':
    case 'tools':
      return { label: 'Tool / Asset', url: '/tools-and-assets' };
    case 'timeattendance':
    case 'attendance':
      return { label: 'Attendance', url: '/attendance' };
    case 'tickets':
    case 'ticket':
      return { label: 'Ticket', url: id ? `/tickets/${id}` : '/tickets' };
    case 'purchaserequests':
    case 'purchaserequest':
      return { label: 'Purchase Request', url: '/purchase-requests' };
    case 'appointments':
    case 'appointment':
      return { label: 'Appointment', url: id ? `/appointment/${id}/edit` : '/appointment' };
    case 'meetings':
    case 'meeting':
      return { label: 'Meeting', url: '/meetings' };
    case 'enquiries':
    case 'enquiry':
      return { label: 'Enquiry', url: '/enquiries' };
    case 'followups':
    case 'followup':
      return { label: 'Follow-Up', url: '/follow-ups' };
    case 'sitedetails':
    case 'sitedetail':
      return { label: 'Site Details', url: id ? `/site-details/${id}` : '/site-details' };
    case 'clients':
    case 'client':
      return { label: 'Client', url: '/clients' };
    case 'schedules':
    case 'schedule':
      return { label: 'Schedule', url: '/schedule' };
    default: {
      const pretty = collection
        .replace(/[-_]+/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
      return { label: pretty || 'Module', url: '/' };
    }
  }
}

function buildDetailSummary(
  collection: string,
  action: 'created' | 'updated',
  record: any,
  patchBody?: any,
  previous?: any
): string {
  const key = collection.toLowerCase().replace(/[-_\s]/g, '');
  const itemTitle =
    record?.title ||
    record?.name ||
    record?.assetType ||
    record?.siteName ||
    record?.clientName ||
    (record?.date ? `Date ${record.date}` : '') ||
    'Entry';

  const parts: string[] = [String(itemTitle)];

  if (record?.clientName && String(record.clientName).trim()) {
    parts.push(String(record.clientName).trim());
  } else if (record?.projectName && String(record.projectName).trim()) {
    parts.push(String(record.projectName).trim());
  }

  if (key === 'timeattendance' || key === 'attendance') {
    if (patchBody?.checkOutTime) {
      parts.push('Checked out');
    } else if (action === 'created' || patchBody?.checkInTime) {
      parts.push('Checked in');
    }
  } else if (patchBody && typeof patchBody === 'object') {
    if (typeof patchBody.status === 'string' && patchBody.status.trim()) {
      const prevStatus = previous?.status;
      if (prevStatus && prevStatus !== patchBody.status) {
        parts.push(`Status: ${prevStatus} → ${patchBody.status}`);
      } else {
        parts.push(`Status: ${patchBody.status}`);
      }
    }
    if (typeof patchBody.result === 'string' && patchBody.result.trim()) {
      parts.push(`Result: ${patchBody.result}`);
    }
    if (key === 'projects' && Array.isArray(patchBody.groupWorkLogs)) {
      parts.push('Work log updated');
    }
    if ((key === 'amcs' || key === 'amc') && Array.isArray(patchBody.ppmVisits)) {
      parts.push('PPM visit updated');
    }
    if (
      (key === 'troubleshooting' || key === 'troubleshootings') &&
      typeof (patchBody.resolvedSummary ?? record?.resolvedSummary) === 'string' &&
      String(patchBody.resolvedSummary ?? record?.resolvedSummary).trim()
    ) {
      const summaryText = String(patchBody.resolvedSummary ?? record?.resolvedSummary).trim();
      parts.push(summaryText.length > 90 ? `${summaryText.slice(0, 87)}...` : summaryText);
    }
  } else if (action === 'created' && typeof record?.status === 'string' && record.status.trim()) {
    parts.push(`Status: ${record.status}`);
  }

  return parts.join(' • ');
}

function parseArr(raw: any): any[] {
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

function collectProjectGroupLogs(proj: any): any[] {
  if (!proj || typeof proj !== 'object') return [];
  const topLogs = parseArr(proj.groupWorkLogs);
  const sites = parseArr(proj.projectSites);
  const siteLogs = sites.flatMap((s) => parseArr(s?.groupWorkLogs));
  return [...topLogs, ...siteLogs];
}

function detectNewProjectDailyTask(previous: any, record: any, patchBody: any): {
  addedCount: number;
  latestLog: any | null;
} {
  const prevLogs = collectProjectGroupLogs(previous);
  const nextLogs = collectProjectGroupLogs({
    groupWorkLogs: patchBody?.groupWorkLogs ?? record?.groupWorkLogs,
    projectSites: patchBody?.projectSites ?? record?.projectSites,
  });

  if (nextLogs.length === 0) return { addedCount: 0, latestLog: null };
  const prevIds = new Set(prevLogs.map((l) => l?.id).filter(Boolean));
  const added = nextLogs.filter((l) => l?.id && !prevIds.has(l.id));
  if (added.length > 0) {
    return { addedCount: added.length, latestLog: added[added.length - 1] };
  }
  if (nextLogs.length > prevLogs.length) {
    return { addedCount: nextLogs.length - prevLogs.length, latestLog: nextLogs[nextLogs.length - 1] };
  }
  return { addedCount: 0, latestLog: null };
}

export async function notifyAdminsOnUserModuleChange(params: {
  collection: string;
  action: 'created' | 'updated';
  recordId?: string;
  record: any;
  patchBody?: any;
  previous?: any;
}) {
  const { collection, action, recordId, record, patchBody, previous } = params;
  if (!record || !isUserUpdateNotifiableCollection(collection)) return;

  const fallbackUid =
    patchBody?.updatedByUid ||
    record?.updatedByUid ||
    patchBody?.createdByUid ||
    record?.createdByUid ||
    null;
  const actor = await getRequestActor(fallbackUid);
  if (!actor) return;

  const colKey = collection.toLowerCase().replace(/[-_\s]/g, '');
  const isProject = colKey === 'projects' || colKey === 'project';
  const dailyTaskInfo =
    isProject && action === 'updated'
      ? detectNewProjectDailyTask(previous, record, patchBody)
      : { addedCount: 0, latestLog: null };
  const isNewDailyTask = dailyTaskInfo.addedCount > 0;

  // For regular module updates, only notify admins & managers when a non-admin/non-manager makes the change.
  // For new Daily Tasks added in a project, notify Admins & Managers (excluding the actor themselves).
  if (!isNewDailyTask && isAdminOrManagerRole(actor.role)) return;

  const recipients = await db.user.findMany({
    where: {
      status: { notIn: ['inactive', 'disabled'] },
    },
    select: { id: true, role: true, dashboardSettings: true },
  });

  const isTroubleshooting = colKey === 'troubleshooting' || colKey === 'troubleshootings';
  const isMatrixAlertModule = [
    'troubleshooting',
    'troubleshootings',
    'generaltasks',
    'generaltask',
    'sitevisits',
    'sitevisit',
    'inspections',
    'inspection',
  ].includes(colKey);
  const nextStatus = String(patchBody?.status ?? record?.status ?? '').trim().toLowerCase();
  const prevStatus = String(previous?.status ?? '').trim().toLowerCase();
  const isResolvedNow = isTroubleshooting && nextStatus === 'resolved' && nextStatus !== prevStatus;
  const isCompletedNow =
    ['done', 'completed', 'resolved'].includes(nextStatus) && nextStatus !== prevStatus;

  let targetIds: string[];
  if (isMatrixAlertModule) {
    const savedMatrix = await DataService.getDoc('rolePermissions', 'matrix').catch(() => null);
    const matrix = mergeWithDefaultMatrix(savedMatrix?.matrix || null);
    targetIds = recipients
      .filter((u) => {
        if (u.id === actor.id) return false;
        if (!shouldSendNotificationToUser(u.dashboardSettings, undefined, undefined, 'moduleUpdates', u.role)) {
          return false;
        }
        const perm = getRoleModulePermission(matrix, u.role, 'troubleshooting_alerts');
        return perm !== 'none';
      })
      .map((u) => u.id);
  } else {
    targetIds = recipients
      .filter(
        (u) =>
          u.id !== actor.id &&
          isAdminOrManagerRole(u.role) &&
          shouldSendNotificationToUser(u.dashboardSettings, undefined, undefined, 'moduleUpdates', u.role)
      )
      .map((u) => u.id);
  }

  if (targetIds.length === 0) return;

  const actorName = actor.displayName || actor.email || 'User';
  const { label, url } = getModuleMeta(collection, recordId || record?.id);

  const title = isNewDailyTask
    ? `Daily Task Added by ${actorName}`
    : action === 'created'
      ? `New ${label} by ${actorName}`
      : isResolvedNow
        ? `Troubleshooting Resolved by ${actorName}`
        : isCompletedNow
          ? `${label} Completed by ${actorName}`
          : `${label} Updated by ${actorName}`;

  let body = buildDetailSummary(collection, action, record, patchBody, previous);
  if (isNewDailyTask && dailyTaskInfo.latestLog) {
    const log = dailyTaskInfo.latestLog;
    const projName = record?.name || record?.title || 'Project';
    const dateStr = log?.date ? ` • ${log.date}` : '';
    const hrsStr = log?.hours ? ` (${log.hours}h)` : '';
    const taskCount = Array.isArray(log?.loggedTasks) ? log.loggedTasks.length : 0;
    const taskStr = taskCount > 0 ? ` • ${taskCount} task${taskCount === 1 ? '' : 's'}` : '';
    body = `${projName}${dateStr}${hrsStr}${taskStr}`;
  }

  await Promise.all(
    targetIds.map(async (userId) => {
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
        publishRealtimeEvent('appNotifications', undefined, 'create');
      } catch (err: any) {
        console.warn('[AdminUpdateNotifications] Failed to save AppNotification:', err?.message || err);
      }

      await sendFcmPushToUser(userId, title, body, url).catch(() => {});
    })
  );
}

export async function notifyAdminsOnUserLogin(params: {
  userId: string;
  userName: string;
  userEmail: string;
  platform: string;
  deviceModel: string;
  ipAddress: string;
}) {
  const { userId, userName, userEmail, platform, deviceModel, ipAddress } = params;
  const admins = await db.user
    .findMany({
      where: {
        role: { in: ['admin', 'administrator', 'manager'] },
        status: { notIn: ['inactive', 'disabled'] },
      },
      select: { id: true, role: true, dashboardSettings: true },
    })
    .catch(() => []);

  const targetIds = admins
    .filter((a) => a.id !== userId && shouldSendNotificationToUser(a.dashboardSettings, undefined, undefined, 'loginAlerts', a.role))
    .map((a) => a.id);
  if (targetIds.length === 0) return;

  const isMobile = platform === 'Android' || platform === 'iOS';
  const sourceLabel = isMobile ? platform : 'PC / Web';
  const display = userName || userEmail || 'User';
  const title = `User Login: ${display} (${sourceLabel})`;
  const body = `${deviceModel || sourceLabel}${ipAddress && ipAddress !== 'Unknown' ? ` • IP: ${ipAddress}` : ''}`;
  const url = '/users';

  await Promise.all(
    targetIds.map(async (adminId) => {
      await db.appNotification
        .create({
          data: {
            userId: adminId,
            title,
            body,
            url,
            read: false,
          },
        })
        .catch(() => {});
      publishRealtimeEvent('appNotifications', undefined, 'create');
      await sendFcmPushToUser(adminId, title, body, url).catch(() => {});
    })
  );
}
