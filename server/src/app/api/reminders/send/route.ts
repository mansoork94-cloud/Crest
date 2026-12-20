import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { extractTroubleshootingAssigneeUids, sendFcmPushToUser } from '@/lib/fcm';
import { getRoleModulePermission, mergeWithDefaultMatrix } from '@/lib/permissions';

const COMPLETED_STATUSES = new Set(['resolved', 'completed', 'done', 'cancelled', 'closed']);

type SupportedModule = 'troubleshooting' | 'generalTasks' | 'siteVisits' | 'inspections' | 'projects';

function normalizeModule(raw?: string | null): SupportedModule | null {
  const k = String(raw || '').trim().toLowerCase().replace(/[-_\s]/g, '');
  if (k === 'troubleshooting' || k === 'troubleshootings') return 'troubleshooting';
  if (k === 'generaltasks' || k === 'generaltask') return 'generalTasks';
  if (k === 'sitevisits' || k === 'sitevisit') return 'siteVisits';
  if (k === 'inspections' || k === 'inspection') return 'inspections';
  if (k === 'projects' || k === 'project') return 'projects';
  return null;
}

const MODULE_META: Record<
  SupportedModule,
  { label: string; plural: string; listUrl: string; itemUrl: (id: string) => string }
> = {
  troubleshooting: {
    label: 'Troubleshooting',
    plural: 'Troubleshooting Entries',
    listUrl: '/troubleshooting',
    itemUrl: (id) => `/troubleshooting/${id}/edit`,
  },
  generalTasks: {
    label: 'General Task',
    plural: 'General Tasks',
    listUrl: '/general-tasks',
    itemUrl: (id) => `/general-tasks/${id}`,
  },
  siteVisits: {
    label: 'Site Visit',
    plural: 'Site Visits',
    listUrl: '/site-visit',
    itemUrl: (id) => `/site-visit/${id}/edit`,
  },
  inspections: {
    label: 'Inspection',
    plural: 'Inspections',
    listUrl: '/inspection',
    itemUrl: (id) => `/inspection/${id}/edit`,
  },
  projects: {
    label: 'Project',
    plural: 'Projects',
    listUrl: '/projects',
    itemUrl: (id) => `/projects/${id}`,
  },
};

function extractUidsFromAny(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item : item?.uid || item?.userId || item?.id || ''))
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0 && v !== 'null');
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'null') return [];
    if (trimmed.startsWith('[')) {
      try {
        return extractUidsFromAny(JSON.parse(trimmed));
      } catch {
        return [];
      }
    }
    return [trimmed];
  }
  return [];
}

function extractAssignees(mod: SupportedModule, record: any): string[] {
  if (!record) return [];
  if (mod === 'troubleshooting') {
    return extractTroubleshootingAssigneeUids(record);
  }
  if (mod === 'projects') {
    let members: any[] = [];
    if (Array.isArray(record.members)) {
      members = record.members;
    } else if (typeof record.members === 'string') {
      try {
        const parsed = JSON.parse(record.members);
        if (Array.isArray(parsed)) members = parsed;
      } catch {
        members = [];
      }
    }
    const leadUids = members
      .filter((m: any) => String(m?.role || '').trim().toLowerCase() === 'lead')
      .map((m: any) => m?.uid || m?.userId || m?.id || '')
      .filter((v: any): v is string => typeof v === 'string' && v.trim().length > 0 && v !== 'null');
    return Array.from(new Set(leadUids));
  }
  const set = new Set<string>([
    ...extractUidsFromAny(record.memberUids),
    ...extractUidsFromAny(record.members),
    ...extractUidsFromAny(record.inspectorUids),
    ...extractUidsFromAny(record.inspectors),
    ...extractUidsFromAny(record.assistanceUids),
    ...extractUidsFromAny(record.assistance),
    ...extractUidsFromAny(record.assignedToUids),
    ...extractUidsFromAny(record.assignedTo),
    ...extractUidsFromAny(record.assignedToUid),
    ...extractUidsFromAny(record.inspectorUid),
  ]);
  return Array.from(set);
}

function isAdminOrManager(role?: string | null): boolean {
  const r = String(role || '').trim().toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'manager';
}

async function getAuthenticatedActor() {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.uid) return null;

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
  if (!user || user.status === 'inactive' || user.status === 'disabled') return null;
  return user;
}

export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const savedMatrix = await DataService.getDoc('rolePermissions', 'matrix').catch(() => null);
    const matrix = mergeWithDefaultMatrix(savedMatrix?.matrix || null);
    const alertPerm = getRoleModulePermission(matrix, actor.role, 'troubleshooting_alerts');
    if (!isAdminOrManager(actor.role) && alertPerm !== 'full') {
      return NextResponse.json(
        { error: 'Your role does not have permission to send reminders.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const mod = normalizeModule(body?.module);
    if (!mod) {
      return NextResponse.json(
        { error: 'Invalid module. Expected troubleshooting, generalTasks, siteVisits, or inspections.' },
        { status: 400 }
      );
    }

    const itemId =
      typeof body?.itemId === 'string' && body.itemId.trim() ? body.itemId.trim() : null;
    const customNote =
      typeof body?.note === 'string' && body.note.trim() ? body.note.trim() : null;

    const meta = MODULE_META[mod];
    const actorName = actor.displayName || actor.email || 'Management';

    // Mode 1: Single item reminder
    if (itemId) {
      const record: any = await DataService.getDoc(mod, itemId);
      if (!record) {
        return NextResponse.json({ error: `${meta.label} not found.` }, { status: 404 });
      }
      const statusLower = String(record.status || '').trim().toLowerCase();
      if (COMPLETED_STATUSES.has(statusLower)) {
        return NextResponse.json(
          { error: `This ${meta.label.toLowerCase()} is already completed.` },
          { status: 400 }
        );
      }

      const assigneeUids = extractAssignees(mod, record);
      if (assigneeUids.length === 0) {
        return NextResponse.json(
          {
            error:
              mod === 'projects'
                ? 'No project lead assigned to this project.'
                : `No assigned user found for this ${meta.label.toLowerCase()}.`,
          },
          { status: 400 }
        );
      }

      const title = mod === 'projects' ? 'Project Update Reminder' : `${meta.label} Reminder`;
      const itemName = record.title || record.name || meta.label;
      const clientOrSite = record.clientName || record.siteName || record.projectName || '';
      const clientPart = clientOrSite ? ` • ${clientOrSite}` : '';
      const statusPart = record.status ? ` (${record.status})` : '';
      const notePart = customNote ? ` — ${customNote}` : '';
      const msgBody =
        mod === 'projects'
          ? `${actorName} requested a project update for: ${itemName}${clientPart}${notePart}`
          : `${actorName} reminded you to update: ${itemName}${clientPart}${statusPart}${notePart}`;
      const url = meta.itemUrl(record.id);

      await Promise.all(
        assigneeUids.map(async (userId) => {
          await db.appNotification
            .create({ data: { userId, title, body: msgBody, url, read: false } })
            .catch(() => {});
          await sendFcmPushToUser(userId, title, msgBody, url).catch(() => {});
        })
      );

      return NextResponse.json({
        ok: true,
        notifiedUsers: assigneeUids.length,
        unresolvedCount: 1,
      });
    }

    // Mode 2: Bulk reminder for all unresolved items in this module
    const allItems: any[] = (await DataService.getCollection(mod)) || [];
    const unresolved = allItems.filter(
      (item) => !COMPLETED_STATUSES.has(String(item?.status || '').trim().toLowerCase())
    );

    if (unresolved.length === 0) {
      return NextResponse.json({
        ok: true,
        notifiedUsers: 0,
        unresolvedCount: 0,
        message: `No pending ${meta.plural.toLowerCase()} found.`,
      });
    }

    const itemsByUser = new Map<string, any[]>();
    for (const item of unresolved) {
      const uids = extractAssignees(mod, item);
      for (const uid of uids) {
        const list = itemsByUser.get(uid) || [];
        list.push(item);
        itemsByUser.set(uid, list);
      }
    }

    if (itemsByUser.size === 0) {
      return NextResponse.json({
        ok: true,
        notifiedUsers: 0,
        unresolvedCount: unresolved.length,
        message: `Pending ${meta.plural.toLowerCase()} have no assigned users.`,
      });
    }

    await Promise.all(
      Array.from(itemsByUser.entries()).map(async ([userId, userItems]) => {
        const count = userItems.length;
        const first = userItems[0];
        const title =
          count === 1
            ? `Pending ${meta.label} Reminder`
            : `Reminder: ${count} Pending ${meta.plural}`;
        const previewTitles = userItems
          .slice(0, 2)
          .map((it) => it.title || it.name || meta.label)
          .join(', ');
        const extra = count > 2 ? ` +${count - 2} more` : '';
        const msgBody = `${actorName} reminded you about pending ${count > 1 ? meta.plural.toLowerCase() : meta.label.toLowerCase()}: ${previewTitles}${extra}`;
        const url = count === 1 && first?.id ? meta.itemUrl(first.id) : meta.listUrl;

        await db.appNotification
          .create({ data: { userId, title, body: msgBody, url, read: false } })
          .catch(() => {});
        await sendFcmPushToUser(userId, title, msgBody, url).catch(() => {});
      })
    );

    return NextResponse.json({
      ok: true,
      notifiedUsers: itemsByUser.size,
      unresolvedCount: unresolved.length,
    });
  } catch (error: any) {
    console.error('[ModuleReminder] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to send reminders.' },
      { status: 500 }
    );
  }
}
