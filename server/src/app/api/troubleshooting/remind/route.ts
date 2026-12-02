import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { extractTroubleshootingAssigneeUids, sendFcmPushToUser } from '@/lib/fcm';
import { getRoleModulePermission, mergeWithDefaultMatrix } from '@/lib/permissions';

const RESOLVED_STATUSES = new Set(['resolved', 'completed', 'cancelled', 'closed']);

function isAdminOrManager(role?: string | null): boolean {
  const r = String(role || '').trim().toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'manager';
}

async function getAuthenticatedManagerOrAdmin() {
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
    const actor = await getAuthenticatedManagerOrAdmin();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const savedMatrix = await DataService.getDoc('rolePermissions', 'matrix').catch(() => null);
    const matrix = mergeWithDefaultMatrix(savedMatrix?.matrix || null);
    const alertPerm = getRoleModulePermission(matrix, actor.role, 'troubleshooting_alerts');
    if (!isAdminOrManager(actor.role) && alertPerm !== 'full') {
      return NextResponse.json(
        { error: 'Your role does not have permission to send troubleshooting reminders.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const troubleshootingId =
      typeof body?.troubleshootingId === 'string' && body.troubleshootingId.trim()
        ? body.troubleshootingId.trim()
        : null;
    const customNote =
      typeof body?.note === 'string' && body.note.trim() ? body.note.trim() : null;

    const actorName = actor.displayName || actor.email || 'Management';

    // Mode 1: Single troubleshooting entry reminder
    if (troubleshootingId) {
      const record: any = await DataService.getDoc('troubleshooting', troubleshootingId);
      if (!record) {
        return NextResponse.json({ error: 'Troubleshooting entry not found.' }, { status: 404 });
      }
      const statusLower = String(record.status || '').trim().toLowerCase();
      if (RESOLVED_STATUSES.has(statusLower)) {
        return NextResponse.json(
          { error: 'This troubleshooting entry is already resolved.' },
          { status: 400 }
        );
      }

      const assigneeUids = extractTroubleshootingAssigneeUids(record);
      if (assigneeUids.length === 0) {
        return NextResponse.json(
          { error: 'No assigned user found for this troubleshooting entry.' },
          { status: 400 }
        );
      }

      const title = 'Troubleshooting Reminder';
      const clientPart = record.clientName ? ` • ${record.clientName}` : '';
      const statusPart = record.status ? ` (${record.status})` : '';
      const notePart = customNote ? ` — ${customNote}` : '';
      const msgBody = `${actorName} reminded you to update: ${record.title || 'Troubleshooting'}${clientPart}${statusPart}${notePart}`;
      const url = `/troubleshooting/${record.id}/edit`;

      await Promise.all(
        assigneeUids.map(async (userId) => {
          await db.appNotification
            .create({
              data: { userId, title, body: msgBody, url, read: false },
            })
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

    // Mode 2: Bulk reminder for all unresolved troubleshooting entries
    const allItems: any[] = (await DataService.getCollection('troubleshooting')) || [];
    const unresolved = allItems.filter(
      (item) => !RESOLVED_STATUSES.has(String(item?.status || '').trim().toLowerCase())
    );

    if (unresolved.length === 0) {
      return NextResponse.json({
        ok: true,
        notifiedUsers: 0,
        unresolvedCount: 0,
        message: 'No unresolved troubleshooting entries found.',
      });
    }

    const itemsByUser = new Map<string, any[]>();
    for (const item of unresolved) {
      const uids = extractTroubleshootingAssigneeUids(item);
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
        message: 'Unresolved entries have no assigned users.',
      });
    }

    await Promise.all(
      Array.from(itemsByUser.entries()).map(async ([userId, userItems]) => {
        const count = userItems.length;
        const first = userItems[0];
        const title =
          count === 1
            ? 'Unresolved Troubleshooting Reminder'
            : `Reminder: ${count} Unresolved Troubleshooting Entries`;
        const previewTitles = userItems
          .slice(0, 2)
          .map((it) => it.title || 'Troubleshooting')
          .join(', ');
        const extra = count > 2 ? ` +${count - 2} more` : '';
        const msgBody = `${actorName} reminded you about unresolved ticket${count > 1 ? 's' : ''}: ${previewTitles}${extra}`;
        const url = count === 1 && first?.id ? `/troubleshooting/${first.id}/edit` : '/troubleshooting';

        await db.appNotification
          .create({
            data: { userId, title, body: msgBody, url, read: false },
          })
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
    console.error('[TroubleshootingRemind] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to send reminders.' },
      { status: 500 }
    );
  }
}
