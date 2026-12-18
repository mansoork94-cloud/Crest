import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { sendFcmPushToUser } from '@/lib/fcm';
import { DataService } from '@/services/data-service';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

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

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user || !isApproverRole(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const action = String(body.action || 'manual-punch');
    const actorName =
      user.displayName ||
      `${user.firstName || ''} ${user.lastName || ''}`.trim() ||
      user.email;

    // Action 1: Send Check-in Reminder Push to one or multiple staff members
    if (action === 'remind-checkin') {
      const userIds: string[] = Array.isArray(body.userIds) ? body.userIds.filter(Boolean) : [];
      const customMessage = String(body.message || '').trim();
      if (userIds.length === 0) {
        return NextResponse.json({ error: 'No staff selected to remind.' }, { status: 400 });
      }

      const title = 'Attendance Check-In Reminder';
      const notifBody =
        customMessage ||
        `Hi! Please remember to mark your attendance check-in for today. (Sent by ${actorName})`;
      const url = '/attendance';

      await Promise.all(
        userIds.map(async (uid) => {
          try {
            await db.appNotification.create({
              data: { userId: uid, title, body: notifBody, url, read: false },
            });
            await sendFcmPushToUser(uid, title, notifBody, url);
          } catch {
            // ignore per-user push errors
          }
        })
      );

      DataService.invalidateCache('appNotifications');
      publishRealtimeEvent('appNotifications', undefined, 'create');
      return NextResponse.json({ success: true, remindedCount: userIds.length });
    }

    // Action 1b: Cancel Check-Out (clear checkOutTime & GPS so shift returns to On Shift)
    if (action === 'cancel-checkout') {
      const attendanceId = String(body.attendanceId || '').trim();
      const notifyStaff = body.notifyStaff !== false;
      if (!attendanceId) {
        return NextResponse.json({ error: 'Attendance ID is required.' }, { status: 400 });
      }
      const existing = await db.timeAttendance.findUnique({ where: { id: attendanceId } });
      if (!existing) {
        return NextResponse.json({ error: 'Attendance record not found.' }, { status: 404 });
      }
      const record = await db.timeAttendance.update({
        where: { id: attendanceId },
        data: {
          checkOutTime: null,
          checkOutLatitude: null,
          checkOutLongitude: null,
        },
      });

      if (notifyStaff && record.userId !== user.id) {
        const title = 'Check-Out Cancelled';
        const notifBody = `Your check-out for ${record.date} was cancelled by ${actorName}. Your shift is active again.`;
        const url = '/attendance';
        try {
          await db.appNotification.create({
            data: { userId: record.userId, title, body: notifBody, url, read: false },
          });
          await sendFcmPushToUser(record.userId, title, notifBody, url);
        } catch {
          // ignore push failure
        }
      }

      DataService.invalidateCache('timeAttendance');
      publishRealtimeEvent('timeAttendance', record.id, 'update');
      if (notifyStaff && record.userId !== user.id) {
        publishRealtimeEvent('appNotifications', undefined, 'create');
      }
      return NextResponse.json({ data: record }, { status: 200 });
    }

    // Action 2: Manual Attendance Entry / Regularization by Admin/Manager
    const targetUserId = String(body.userId || '').trim();
    const date = String(body.date || '').trim();
    const checkOutDate = String(body.checkOutDate || '').trim() || date;
    const checkInTimeRaw = body.checkInTime ? String(body.checkInTime).trim() : null;
    const checkOutTimeRaw = body.checkOutTime ? String(body.checkOutTime).trim() : null;
    const attendanceId = body.attendanceId ? String(body.attendanceId).trim() : null;
    const notifyStaff = body.notifyStaff !== false;

    if (!targetUserId || !date || !checkInTimeRaw) {
      return NextResponse.json(
        { error: 'Staff member, check-in date, and check-in time are required.' },
        { status: 400 }
      );
    }

    const checkInIso = combineDateAndTimeIso(date, checkInTimeRaw);
    const checkOutIso = checkOutTimeRaw ? combineDateAndTimeIso(checkOutDate, checkOutTimeRaw) : null;
    if (!checkInIso) {
      return NextResponse.json({ error: 'Invalid check-in date or time format.' }, { status: 400 });
    }
    if (checkOutTimeRaw && !checkOutIso) {
      return NextResponse.json({ error: 'Invalid check-out date or time format.' }, { status: 400 });
    }
    if (checkOutIso && new Date(checkOutIso).getTime() < new Date(checkInIso).getTime()) {
      return NextResponse.json(
        { error: 'Check-out date & time cannot be earlier than check-in date & time.' },
        { status: 400 }
      );
    }

    let record;
    if (attendanceId) {
      record = await db.timeAttendance.update({
        where: { id: attendanceId },
        data: {
          date,
          checkInTime: checkInIso,
          checkOutTime: checkOutIso,
        },
      });
    } else {
      record = await db.timeAttendance.create({
        data: {
          userId: targetUserId,
          date,
          checkInTime: checkInIso,
          checkOutTime: checkOutIso,
        },
      });
    }

    if (notifyStaff && targetUserId !== user.id) {
      const title = 'Attendance Updated by Admin';
      const outDisplay = checkOutTimeRaw
        ? checkOutDate !== date
          ? `${checkOutDate} ${checkOutTimeRaw}`
          : checkOutTimeRaw
        : '';
      const notifBody = `Your attendance for ${date} was ${attendanceId ? 'updated' : 'recorded'} (${checkInTimeRaw}${outDisplay ? ` - ${outDisplay}` : ''}) by ${actorName}.`;
      const url = '/attendance';
      try {
        await db.appNotification.create({
          data: { userId: targetUserId, title, body: notifBody, url, read: false },
        });
        await sendFcmPushToUser(targetUserId, title, notifBody, url);
      } catch {
        // ignore push failure
      }
    }

    DataService.invalidateCache('timeAttendance');
    publishRealtimeEvent('timeAttendance', record.id, attendanceId ? 'update' : 'create');
    if (notifyStaff && targetUserId !== user.id) {
      publishRealtimeEvent('appNotifications', undefined, 'create');
    }

    return NextResponse.json({ data: record }, { status: 201 });
  } catch (error: any) {
    console.error('[Attendance Manual POST] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to save attendance' }, { status: 500 });
  }
}
