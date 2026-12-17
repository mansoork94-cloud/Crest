import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { sendFcmPushToUser } from '@/lib/fcm';
import { publishRealtimeEvent } from '@/lib/realtime-bus';
import { getAttendancePolicy } from '@/lib/attendance-policy-server';

export const dynamic = 'force-dynamic';

export interface OvertimeRecord {
  id: string;
  userId: string;
  userName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  hours: number;
  otType: 'Normal OT' | 'Night OT' | 'Weekend / Holiday OT';
  multiplier: number;
  projectOrSite?: string;
  reason: string;
  source: 'manual' | 'auto-converted' | 'staff-request';
  attendanceId?: string | null;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdByUid: string;
  createdByName: string;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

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
  return r === 'admin' || r === 'administrator' || r === 'hr' || r === 'manager' || r === 'office-staff';
}

function calcHoursBetween(startTime?: string, endTime?: string): number {
  if (!startTime || !endTime) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  let diffMins = eh * 60 + em - (sh * 60 + sm);
  if (diffMins < 0) diffMins += 24 * 60; // overnight OT
  return Math.round((diffMins / 60) * 100) / 100;
}

export async function GET(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(request.url);
    const startDate = url.searchParams.get('startDate') || '';
    const endDate = url.searchParams.get('endDate') || '';
    const statusFilter = url.searchParams.get('status') || '';
    const userIdFilter = url.searchParams.get('userId') || '';
    const privileged = isApproverRole(user.role);

    await DataService.ensureCollectionTableExists('overtimeRecords');
    const allRows = ((await DataService.getCollection('overtimeRecords').catch(() => [])) || []) as OvertimeRecord[];

    const filtered = allRows
      .filter((row) => {
        if (!privileged && row.userId !== user.id) return false;
        if (privileged && userIdFilter && userIdFilter !== 'ALL' && row.userId !== userIdFilter) return false;
        if (startDate && row.date < startDate) return false;
        if (endDate && row.date > endDate) return false;
        if (statusFilter && statusFilter !== 'ALL' && row.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const d = String(b.date || '').localeCompare(String(a.date || ''));
        if (d !== 0) return d;
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });

    return NextResponse.json({ data: filtered });
  } catch (error: any) {
    console.error('[Attendance OT GET] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load OT records' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const privileged = isApproverRole(user.role);
    const policy = await getAttendancePolicy();

    const targetUserId = privileged && body.userId ? String(body.userId).trim() : user.id;
    const date = String(body.date || '').trim();
    const startTime = String(body.startTime || '18:00').trim();
    const endTime = String(body.endTime || '20:00').trim();
    const explicitHours = Number(body.hours);
    const hours =
      !Number.isNaN(explicitHours) && explicitHours > 0
        ? Math.round(explicitHours * 100) / 100
        : calcHoursBetween(startTime, endTime);

    if (!targetUserId || !date || hours <= 0) {
      return NextResponse.json(
        { error: 'Staff member, date, and valid OT hours (> 0) are required.' },
        { status: 400 }
      );
    }

    const otTypeRaw = String(body.otType || 'Normal OT');
    const otType: OvertimeRecord['otType'] =
      otTypeRaw === 'Night OT' || otTypeRaw === 'Weekend / Holiday OT' ? otTypeRaw : 'Normal OT';

    const defaultMultiplier =
      otType === 'Weekend / Holiday OT'
        ? policy.otHolidayMultiplier
        : otType === 'Night OT'
          ? policy.otNightMultiplier
          : policy.otNormalMultiplier;
    const multiplier = Number(body.multiplier) > 0 ? Number(body.multiplier) : defaultMultiplier;

    const targetUser = await db.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, displayName: true, firstName: true, lastName: true, email: true },
    });
    const targetName =
      targetUser?.displayName ||
      `${targetUser?.firstName || ''} ${targetUser?.lastName || ''}`.trim() ||
      targetUser?.email ||
      'Staff';
    const actorName =
      user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    const autoApprove = privileged && body.autoApprove !== false;
    const status: OvertimeRecord['status'] = autoApprove
      ? 'Approved'
      : policy.otRequireApproval
        ? 'Pending'
        : 'Approved';

    const nowIso = new Date().toISOString();
    const id = `ot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const record: OvertimeRecord = {
      id,
      userId: targetUserId,
      userName: targetName,
      date,
      startTime,
      endTime,
      hours,
      otType,
      multiplier,
      projectOrSite: String(body.projectOrSite || '').trim(),
      reason: String(body.reason || '').trim() || `${otType} (${hours}h)`,
      source: body.source === 'auto-converted' ? 'auto-converted' : privileged ? 'manual' : 'staff-request',
      attendanceId: body.attendanceId ? String(body.attendanceId) : null,
      status,
      createdByUid: user.id,
      createdByName: actorName,
      reviewedByName: status === 'Approved' ? actorName : null,
      reviewedAt: status === 'Approved' ? nowIso : null,
      reviewNote: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await DataService.ensureCollectionTableExists('overtimeRecords');
    await DataService.setDoc('overtimeRecords', id, record);
    DataService.invalidateCache('overtimeRecords');
    publishRealtimeEvent('overtimeRecords', id, 'create');

    // Notifications
    if (status === 'Pending') {
      const approvers = await db.user.findMany({
        where: {
          status: 'active',
          role: { in: ['admin', 'administrator', 'hr', 'manager'] },
        },
        select: { id: true },
      });
      const title = `New Overtime Request (${hours}h)`;
      const msg = `${targetName} requested ${hours}h ${otType} on ${date}: ${record.reason.slice(0, 80)}`;
      const url = '/attendance?tab=ot';
      await Promise.all(
        approvers
          .filter((a) => a.id !== user.id)
          .map(async (a) => {
            await db.appNotification
              .create({ data: { userId: a.id, title, body: msg, url, read: false } })
              .catch(() => {});
            await sendFcmPushToUser(a.id, title, msg, url).catch(() => {});
          })
      );
      publishRealtimeEvent('appNotifications', undefined, 'create');
    } else if (targetUserId !== user.id) {
      const title = `Overtime Logged (${hours}h)`;
      const msg = `${actorName} logged ${hours}h ${otType} (${multiplier}x) for you on ${date}.`;
      const url = '/attendance?tab=ot';
      await db.appNotification
        .create({ data: { userId: targetUserId, title, body: msg, url, read: false } })
        .catch(() => {});
      await sendFcmPushToUser(targetUserId, title, msg, url).catch(() => {});
      publishRealtimeEvent('appNotifications', undefined, 'create');
    }

    return NextResponse.json({ success: true, data: record }, { status: 201 });
  } catch (error: any) {
    console.error('[Attendance OT POST] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to create OT record' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user || !isApproverRole(user.role)) {
      return NextResponse.json({ error: 'Only Admin, HR, or Manager can review OT records.' }, { status: 403 });
    }

    const body = await request.json();
    const id = String(body.id || '').trim();
    const status = String(body.status || '').trim() as OvertimeRecord['status'];
    const reviewNote = body.reviewNote ? String(body.reviewNote).trim() : null;

    if (!id || !['Approved', 'Rejected', 'Pending'].includes(status)) {
      return NextResponse.json({ error: 'Valid OT id and status are required.' }, { status: 400 });
    }

    const existing = (await DataService.getDoc('overtimeRecords', id).catch(() => null)) as OvertimeRecord | null;
    if (!existing) {
      return NextResponse.json({ error: 'OT record not found.' }, { status: 404 });
    }

    const actorName =
      user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const nowIso = new Date().toISOString();

    const updated: OvertimeRecord = {
      ...existing,
      status,
      hours: Number(body.hours) > 0 ? Number(body.hours) : existing.hours,
      multiplier: Number(body.multiplier) > 0 ? Number(body.multiplier) : existing.multiplier,
      reviewedByName: actorName,
      reviewedAt: nowIso,
      reviewNote,
      updatedAt: nowIso,
    };

    await DataService.setDoc('overtimeRecords', id, updated);
    DataService.invalidateCache('overtimeRecords');
    publishRealtimeEvent('overtimeRecords', id, 'update');

    if (existing.userId && existing.userId !== user.id) {
      const title = `Overtime ${status} (${updated.hours}h)`;
      const msg = `Your ${updated.hours}h ${updated.otType} on ${updated.date} was ${status.toLowerCase()} by ${actorName}.${reviewNote ? ` Note: ${reviewNote}` : ''}`;
      const url = '/attendance?tab=ot';
      await db.appNotification
        .create({ data: { userId: existing.userId, title, body: msg, url, read: false } })
        .catch(() => {});
      await sendFcmPushToUser(existing.userId, title, msg, url).catch(() => {});
      publishRealtimeEvent('appNotifications', undefined, 'create');
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    console.error('[Attendance OT PATCH] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to update OT record' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(request.url);
    const id = String(url.searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'OT id is required.' }, { status: 400 });
    }

    const existing = (await DataService.getDoc('overtimeRecords', id).catch(() => null)) as OvertimeRecord | null;
    if (!existing) {
      return NextResponse.json({ error: 'OT record not found.' }, { status: 404 });
    }

    const privileged = isApproverRole(user.role);
    if (!privileged && (existing.userId !== user.id || existing.status !== 'Pending')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await DataService.deleteDoc('overtimeRecords', id);
    DataService.invalidateCache('overtimeRecords');
    publishRealtimeEvent('overtimeRecords', id, 'delete');

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Attendance OT DELETE] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to delete OT record' }, { status: 500 });
  }
}
