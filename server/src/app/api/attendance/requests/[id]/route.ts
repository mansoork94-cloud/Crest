import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { sendFcmPushToUser } from '@/lib/fcm';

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
  return r === 'admin' || r === 'manager' || r === 'office-staff';
}

function combineDateAndTimeIso(dateStr: string, timeStr?: string | null): string | null {
  if (!dateStr || !timeStr) return null;
  const cleaned = timeStr.trim();
  if (!cleaned) return null;
  if (cleaned.includes('T')) {
    const parsed = new Date(cleaned);
    return isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  const normalized = cleaned.length === 5 ? `${cleaned}:00` : cleaned;
  const dt = new Date(`${dateStr}T${normalized}`);
  if (isNaN(dt.getTime())) return null;
  return dt.toISOString();
}

function normalizeIso(val: any): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'number') return new Date(val).toISOString();
  return String(val);
}

async function fetchRequestById(id: string): Promise<any | null> {
  const rows = (await db.$queryRawUnsafe(
    'SELECT * FROM `LeaveRequest` WHERE `id` = ? LIMIT 1',
    id
  )) as any[];
  return rows[0] || null;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const existing = await fetchRequestById(id);
    if (!existing) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    }

    const canApprove = isApproverRole(user.role);
    const isOwner = existing.userId === user.id;

    if (!canApprove && !isOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const reviewerName =
      user.displayName ||
      `${user.firstName || ''} ${user.lastName || ''}`.trim() ||
      user.email;

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const setClauses: string[] = ['`updatedAt` = ?'];
    const values: any[] = [nowDate];

    let nextStatus = existing.status;
    if (canApprove && body.status && ['Pending', 'Approved', 'Rejected'].includes(body.status)) {
      nextStatus = body.status;
      setClauses.push('`status` = ?');
      values.push(body.status);
      if (body.status !== 'Pending') {
        setClauses.push('`reviewedByUid` = ?', '`reviewedByName` = ?', '`reviewedAt` = ?');
        values.push(user.id, reviewerName, nowIso);
      }
    }
    if (canApprove && body.adminNote !== undefined) {
      setClauses.push('`adminNote` = ?');
      values.push(body.adminNote ? String(body.adminNote).trim() : null);
    }
    if ((isOwner && existing.status === 'Pending') || canApprove) {
      if (body.startDate) {
        setClauses.push('`startDate` = ?');
        values.push(String(body.startDate).trim());
      }
      if (body.endDate) {
        setClauses.push('`endDate` = ?');
        values.push(String(body.endDate).trim());
      }
      if (body.reason) {
        setClauses.push('`reason` = ?');
        values.push(String(body.reason).trim());
      }
      if (body.requestedTimeIn !== undefined) {
        setClauses.push('`requestedTimeIn` = ?');
        values.push(body.requestedTimeIn ? String(body.requestedTimeIn).trim() : null);
      }
      if (body.requestedTimeOut !== undefined) {
        setClauses.push('`requestedTimeOut` = ?');
        values.push(body.requestedTimeOut ? String(body.requestedTimeOut).trim() : null);
      }
    }

    values.push(id);
    await db.$executeRawUnsafe(
      `UPDATE \`LeaveRequest\` SET ${setClauses.join(', ')} WHERE \`id\` = ?`,
      ...values
    );

    const updated = await fetchRequestById(id);

    // Auto-regularize TimeAttendance when approving Missed Check-In / Missed Check-Out / Time Correction
    let attendanceSynced = false;
    const becameApproved = nextStatus === 'Approved' && existing.status !== 'Approved';
    if (
      updated &&
      becameApproved &&
      ['Missed Check-In', 'Missed Check-Out', 'Time Correction'].includes(updated.requestType || '')
    ) {
      try {
        const targetDate = updated.startDate;
        const inIso = combineDateAndTimeIso(targetDate, updated.requestedTimeIn);
        const outIso = combineDateAndTimeIso(targetDate, updated.requestedTimeOut);

        let att = updated.attendanceId
          ? await db.timeAttendance.findUnique({ where: { id: updated.attendanceId } })
          : null;

        if (!att) {
          att = await db.timeAttendance.findFirst({
            where: { userId: updated.userId, date: targetDate },
            orderBy: { checkInTime: 'desc' },
          });
        }

        if (att) {
          const attUpdates: any = {};
          if (inIso) attUpdates.checkInTime = inIso;
          if (outIso) attUpdates.checkOutTime = outIso;
          if (Object.keys(attUpdates).length > 0) {
            await db.timeAttendance.update({
              where: { id: att.id },
              data: attUpdates,
            });
            attendanceSynced = true;
          }
        } else if (inIso) {
          await db.timeAttendance.create({
            data: {
              userId: updated.userId,
              date: targetDate,
              checkInTime: inIso,
              checkOutTime: outIso || null,
            },
          });
          attendanceSynced = true;
        }
      } catch (syncErr) {
        console.warn('[Attendance Requests PATCH] Auto-regularization failed:', syncErr);
      }
    }

    // Push notify the requesting staff member when status changes
    if (updated && nextStatus !== existing.status && updated.userId !== user.id) {
      const dateLabel =
        updated.startDate === updated.endDate
          ? updated.startDate
          : `${updated.startDate} to ${updated.endDate}`;
      const title = `${updated.requestType || 'Attendance'} Request ${nextStatus}`;
      const noteText = updated.adminNote ? ` Note: ${updated.adminNote}` : '';
      const syncText = attendanceSynced ? ' Your attendance log has been updated automatically.' : '';
      const notifBody = `Your ${updated.requestType || 'Leave'} request for ${dateLabel} was ${nextStatus.toLowerCase()} by ${reviewerName}.${syncText}${noteText}`;
      const url = `/attendance?tab=requests`;

      try {
        await db.appNotification.create({
          data: {
            userId: updated.userId,
            title,
            body: notifBody,
            url,
            read: false,
          },
        });
        await sendFcmPushToUser(updated.userId, title, notifBody, url);
      } catch (pushErr) {
        console.warn('[Attendance Requests PATCH] Staff push notify error:', pushErr);
      }
    }

    return NextResponse.json({
      data: updated
        ? {
            ...updated,
            requestType: updated.requestType || 'Leave',
            requestedAt: normalizeIso(updated.requestedAt),
            updatedAt: normalizeIso(updated.updatedAt),
          }
        : null,
      attendanceSynced,
    });
  } catch (error: any) {
    console.error('[Attendance Requests PATCH] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to update request' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const existing = await fetchRequestById(id);
    if (!existing) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    }

    const canApprove = isApproverRole(user.role);
    const isOwnerPending = existing.userId === user.id && existing.status === 'Pending';

    if (!canApprove && !isOwnerPending) {
      return NextResponse.json({ error: 'Only admins or pending owners can delete requests.' }, { status: 403 });
    }

    await db.$executeRawUnsafe('DELETE FROM `LeaveRequest` WHERE `id` = ?', id);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Attendance Requests DELETE] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to delete request' }, { status: 500 });
  }
}
