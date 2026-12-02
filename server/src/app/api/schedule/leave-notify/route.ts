import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { sendFcmPushToUser } from '@/lib/fcm';

async function getAuthorizedActor() {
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
  const role = String(user.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'administrator' && role !== 'manager' && role !== 'office-staff') {
    return null;
  }
  return user;
}

export async function POST(request: Request) {
  try {
    const actor = await getAuthorizedActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const userId = String(body?.userId || '').trim();
    const action = String(body?.action || 'granted').trim();
    const leaveType = String(body?.leaveType || 'Leave').trim();
    const startDate = String(body?.startDate || '').trim();
    const endDate = String(body?.endDate || startDate).trim();
    const replacementDate = String(body?.replacementDate || '').trim();
    const reason = String(body?.reason || '').trim();

    if (!userId || !startDate) {
      return NextResponse.json({ error: 'userId and startDate are required' }, { status: 400 });
    }

    const dateLabel = endDate && endDate !== startDate ? `${startDate} to ${endDate}` : startDate;
    const url = '/attendance/requests';

    let title = `Off-Day / Leave Granted (${dateLabel})`;
    let bodyText = `You have been granted ${leaveType} on ${dateLabel}.${reason ? ` ${reason}` : ''}`;

    if (action === 'taken-back') {
      title = `Leave Recalled — Duty Assigned (${startDate})`;
      bodyText = replacementDate
        ? `Your ${leaveType} on ${startDate} was taken back for duty. Replacement Day in Lieu granted on ${replacementDate}.${reason ? ` Note: ${reason}` : ''}`
        : `Your ${leaveType} on ${startDate} was taken back for duty. Your replacement off-day is marked as Lieu Pending.${reason ? ` Note: ${reason}` : ''}`;
    } else if (action === 'swapped') {
      title = `Leave Swap Applied (${startDate} → ${replacementDate})`;
      bodyText = `Your off-day on ${startDate} has been swapped to ${replacementDate}.${reason ? ` Note: ${reason}` : ''}`;
    } else if (action === 'approved') {
      title = `Leave Approved (${dateLabel})`;
      bodyText = `Your ${leaveType} request for ${dateLabel} has been approved.`;
    }

    await db.appNotification
      .create({
        data: {
          userId,
          title,
          body: bodyText,
          url,
          read: false,
        },
      })
      .catch((err: any) => {
        console.warn('[LeaveNotify] Failed to save AppNotification:', err?.message || err);
      });

    await sendFcmPushToUser(userId, title, bodyText, url).catch(() => {});
    DataService.invalidateCache('appNotifications');

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[LeaveNotify] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to notify user' }, { status: 500 });
  }
}
