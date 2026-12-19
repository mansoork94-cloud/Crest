import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { sendFcmPushToUser } from '@/lib/fcm';
import { publishRealtimeEvent } from '@/lib/realtime-bus';
import { shouldSendNotificationToUser } from '@/lib/user-notification-prefs';
import {
  announcementMatchesUserRole,
  canPublishAnnouncements,
  createAnnouncementRecord,
  deleteAnnouncementRecord,
  listAnnouncementsForUser,
  normalizeStringList,
  normalizeTargetRoles,
} from '@/lib/announcements';

async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.uid) return null;

  let user = await db.user.findUnique({ where: { id: payload.uid } });
  if (!user && payload.email) {
    user = await db.user.findUnique({ where: { email: payload.email } });
  }
  if (!user || user.status === 'inactive' || user.status === 'disabled') return null;
  return user;
}

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get('limit') || '50');
    const canPublish = canPublishAnnouncements(user.role);
    const [announcements, staff] = await Promise.all([
      listAnnouncementsForUser(user.role, limit, user.id),
      canPublish
        ? db.user.findMany({
            where: { status: 'active' },
            select: {
              id: true,
              displayName: true,
              firstName: true,
              lastName: true,
              email: true,
              role: true,
              staffId: true,
            },
            orderBy: { displayName: 'asc' },
          })
        : Promise.resolve([]),
    ]);
    return NextResponse.json({
      announcements,
      canPublish,
      staff: staff.map((s) => ({
        id: s.id,
        name: s.displayName || `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.email,
        email: s.email,
        role: s.role,
        staffId: s.staffId || null,
      })),
    });
  } catch (error: any) {
    console.error('[Announcements GET] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load announcements' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!canPublishAnnouncements(user.role)) {
      return NextResponse.json(
        { error: 'Only Admin, Manager, or Supervisor can publish announcements.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const title = String(body?.title || '').trim();
    const message = String(body?.message || '').trim();
    const priority = String(body?.priority || 'normal').trim().toLowerCase();
    const targetRoles = normalizeTargetRoles(body?.targetRoles);
    const targetUserIds = normalizeStringList(body?.targetUserIds);

    if (!title || title.length < 2) {
      return NextResponse.json({ error: 'Announcement title is required.' }, { status: 400 });
    }
    if (!message || message.length < 3) {
      return NextResponse.json({ error: 'Announcement message is required.' }, { status: 400 });
    }

    // Find all active users matching specific staff IDs OR target roles
    const activeUsers = await db.user.findMany({
      where: { status: 'active' },
      select: { id: true, role: true, displayName: true, firstName: true, lastName: true, email: true, dashboardSettings: true },
    });
    const recipients =
      targetUserIds.length > 0
        ? activeUsers.filter((u) => targetUserIds.includes(u.id))
        : activeUsers.filter((u) => announcementMatchesUserRole(targetRoles, u.role));

    if (targetUserIds.length > 0 && recipients.length === 0) {
      return NextResponse.json(
        { error: 'Please select at least one active staff member.' },
        { status: 400 }
      );
    }

    const targetUserNames =
      targetUserIds.length > 0
        ? recipients.map(
            (u) => u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email
          )
        : [];

    const senderName =
      user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Management';

    const announcement = await createAnnouncementRecord({
      title,
      message,
      priority,
      targetRoles,
      targetUserIds: targetUserIds.length > 0 ? recipients.map((r) => r.id) : [],
      targetUserNames,
      createdByUid: user.id,
      createdByName: senderName,
      createdByRole: user.role || 'admin',
      notifiedCount: recipients.length,
    });

    const notifPrefix = priority === 'urgent' ? '🚨 URGENT' : priority === 'important' ? '📌 Important' : '📢 Announcement';
    const notifTitle = `${notifPrefix}: ${announcement.title}`;
    const notifBody = `${announcement.message} — ${senderName}`;
    const notifUrl = '/announcements';

    await Promise.all(
      recipients.map(async (recipient) => {
        if (
          !shouldSendNotificationToUser(
            recipient.dashboardSettings,
            notifTitle,
            notifUrl,
            'announcements',
            recipient.role
          )
        ) {
          return;
        }
        await db.appNotification
          .create({
            data: {
              userId: recipient.id,
              title: notifTitle,
              body: notifBody.slice(0, 500),
              url: notifUrl,
              read: false,
            },
          })
          .catch(() => {});
        await sendFcmPushToUser(recipient.id, notifTitle, notifBody.slice(0, 300), notifUrl).catch(() => {});
      })
    );
    DataService.invalidateCache('appNotifications');
    publishRealtimeEvent('announcements', announcement.id, 'create');
    publishRealtimeEvent('appNotifications', undefined, 'create');

    return NextResponse.json(
      {
        announcement,
        notifiedCount: recipients.length,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('[Announcements POST] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to publish announcement' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!canPublishAnnouncements(user.role)) {
      return NextResponse.json(
        { error: 'Only Admin, Manager, or Supervisor can delete announcements.' },
        { status: 403 }
      );
    }
    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Announcement ID is required.' }, { status: 400 });
    }
    await deleteAnnouncementRecord(id);
    publishRealtimeEvent('announcements', id, 'delete');
    return NextResponse.json({ deleted: true, id });
  } catch (error: any) {
    console.error('[Announcements DELETE] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to delete announcement' },
      { status: 500 }
    );
  }
}
