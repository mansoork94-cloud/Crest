import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomUUID } from 'crypto';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { sendFcmPushToUser } from '@/lib/fcm';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

const VALID_REQUEST_TYPES = [
  'Leave',
  'Day in Lieu',
  'Advance Leave',
  'Annual Leave',
  'Sick Leave',
  'Emergency Leave',
  'Missed Check-In',
  'Missed Check-Out',
  'Time Correction',
  'Off-Day Swap',
  'Overtime',
  'Half Day',
] as const;

async function getAuthenticatedUser() {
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

function isApproverRole(role?: string | null): boolean {
  const r = String(role || '').toLowerCase();
  return r === 'admin' || r === 'hr' || r === 'manager' || r === 'office-staff';
}

function normalizeIso(val: any): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'number') return new Date(val).toISOString();
  return String(val);
}

function serializeRequest(req: any) {
  return {
    id: req.id,
    userId: req.userId,
    userName: req.userName,
    requestType: req.requestType || 'Leave',
    startDate: req.startDate,
    endDate: req.endDate,
    requestedTimeIn: req.requestedTimeIn || null,
    requestedTimeOut: req.requestedTimeOut || null,
    swapWithDate: req.swapWithDate || null,
    attendanceId: req.attendanceId || null,
    reason: req.reason,
    status: req.status || 'Pending',
    reviewedByUid: req.reviewedByUid || null,
    reviewedByName: req.reviewedByName || null,
    reviewedAt: req.reviewedAt || null,
    adminNote: req.adminNote || null,
    requestedAt: normalizeIso(req.requestedAt),
    updatedAt: normalizeIso(req.updatedAt),
  };
}

export async function GET(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get('scope') || 'auto'; // 'mine' | 'all' | 'auto'
    const statusFilter = searchParams.get('status');
    const typeFilter = searchParams.get('type');

    const canSeeAll = isApproverRole(user.role);
    const clauses: string[] = [];
    const params: any[] = [];

    if (scope === 'mine' || !canSeeAll) {
      clauses.push('`userId` = ?');
      params.push(user.id);
    }
    if (statusFilter && statusFilter !== 'all') {
      clauses.push('`status` = ?');
      params.push(statusFilter);
    }
    if (typeFilter && typeFilter !== 'all') {
      clauses.push("COALESCE(`requestType`, 'Leave') = ?");
      params.push(typeFilter);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = (await db.$queryRawUnsafe(
      `SELECT * FROM \`LeaveRequest\` ${whereSql} ORDER BY \`requestedAt\` DESC`,
      ...params
    )) as any[];

    const data = rows.map(serializeRequest);
    const pendingCount = data.filter((r) => r.status === 'Pending').length;

    return NextResponse.json({
      data,
      pendingCount,
      canApprove: canSeeAll,
    });
  } catch (error: any) {
    console.error('[Attendance Requests GET] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load requests' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const requestTypeRaw = String(body.requestType || 'Leave').trim();
    const requestType = (VALID_REQUEST_TYPES as readonly string[]).includes(requestTypeRaw)
      ? requestTypeRaw
      : 'Leave';

    const startDate = String(body.startDate || '').trim();
    const endDate = String(body.endDate || startDate).trim();
    const reason = String(body.reason || '').trim();
    const requestedTimeIn = body.requestedTimeIn ? String(body.requestedTimeIn).trim() : null;
    const requestedTimeOut = body.requestedTimeOut ? String(body.requestedTimeOut).trim() : null;
    const swapWithDate = body.swapWithDate ? String(body.swapWithDate).trim() : null;
    const attendanceId = body.attendanceId ? String(body.attendanceId).trim() : null;
    const targetApproverUid = body.targetApproverUid ? String(body.targetApproverUid).trim() : null;

    if (!startDate) {
      return NextResponse.json({ error: 'Start date is required.' }, { status: 400 });
    }
    if (endDate < startDate) {
      return NextResponse.json({ error: 'End date cannot be before start date.' }, { status: 400 });
    }
    if (reason.length < 3) {
      return NextResponse.json({ error: 'Please provide a brief reason (at least 3 characters).' }, { status: 400 });
    }

    const displayName =
      user.displayName ||
      `${user.firstName || ''} ${user.lastName || ''}`.trim() ||
      user.email;

    const id = randomUUID();
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();

    await db.$executeRawUnsafe(
      `INSERT INTO \`LeaveRequest\` (
        \`id\`, \`userId\`, \`userName\`, \`requestType\`, \`startDate\`, \`endDate\`,
        \`requestedTimeIn\`, \`requestedTimeOut\`, \`swapWithDate\`, \`attendanceId\`,
        \`reason\`, \`status\`, \`requestedAt\`, \`updatedAt\`
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`,
      id,
      user.id,
      displayName,
      requestType,
      startDate,
      endDate,
      requestedTimeIn,
      requestedTimeOut,
      swapWithDate,
      attendanceId,
      reason,
      nowDate,
      nowDate
    );

    const created = serializeRequest({
      id,
      userId: user.id,
      userName: displayName,
      requestType,
      startDate,
      endDate,
      requestedTimeIn,
      requestedTimeOut,
      swapWithDate,
      attendanceId,
      reason,
      status: 'Pending',
      requestedAt: nowIso,
      updatedAt: nowIso,
    });

    // Notify selected approver (if specified) or all active Admins, HR & Managers
    const approvers = await db.user.findMany({
      where: {
        status: 'active',
        role: { in: ['admin', 'hr', 'manager'] },
        ...(targetApproverUid && targetApproverUid !== 'ALL' ? { id: targetApproverUid } : {}),
      },
      select: { id: true },
    });

    const dateLabel = startDate === endDate ? startDate : `${startDate} to ${endDate}`;
    const timeDetail =
      requestedTimeIn || requestedTimeOut
        ? ` (${requestedTimeIn || '--:--'} - ${requestedTimeOut || '--:--'})`
        : '';
    const notifTitle = `New ${requestType} Request`;
    const notifBody = `${displayName} requested ${requestType} for ${dateLabel}${timeDetail}: ${reason.slice(0, 90)}`;
    const notifUrl = `/attendance?tab=requests`;

    const targets = approvers.filter((a) => a.id !== user.id);
    await Promise.all(
      targets.map(async (adminUser) => {
        try {
          await db.appNotification.create({
            data: {
              userId: adminUser.id,
              title: notifTitle,
              body: notifBody,
              url: notifUrl,
              read: false,
            },
          });
          await sendFcmPushToUser(adminUser.id, notifTitle, notifBody, notifUrl);
        } catch (err) {
          console.warn('[Attendance Requests POST] Push notify error:', err);
        }
      })
    );

    publishRealtimeEvent('attendanceRequests', id, 'create');
    publishRealtimeEvent('leaveRequests', id, 'create');
    publishRealtimeEvent('appNotifications', undefined, 'create');

    return NextResponse.json(
      {
        data: created,
        notifiedAdmins: targets.length,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('[Attendance Requests POST] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to submit request' }, { status: 500 });
  }
}
