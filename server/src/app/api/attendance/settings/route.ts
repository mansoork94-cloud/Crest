import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { publishRealtimeEvent } from '@/lib/realtime-bus';
import {
  DEFAULT_ATTENDANCE_POLICY,
  mergeAttendancePolicy,
} from '@/lib/attendance-policy';
import { invalidateAttendancePolicyCache } from '@/lib/attendance-policy-server';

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

function canEditPolicy(role?: string | null): boolean {
  const r = String(role || '').toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'hr' || r === 'manager';
}

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const saved = await DataService.getDoc('attendanceSettings', 'policy').catch(() => null);
    const policy = mergeAttendancePolicy(saved?.policy || saved || null);

    return NextResponse.json({
      policy,
      updatedAt: saved?.updatedAt || null,
      updatedBy: saved?.updatedBy || null,
      canEdit: canEditPolicy(user.role),
    });
  } catch (error: any) {
    console.error('[Attendance Settings GET] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load attendance settings' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user || !canEditPolicy(user.role)) {
      return NextResponse.json({ error: 'Only Admin, HR, or Manager can update attendance policy.' }, { status: 403 });
    }

    const body = await request.json();
    const isReset = body?.action === 'reset';
    const policy = isReset ? { ...DEFAULT_ATTENDANCE_POLICY } : mergeAttendancePolicy(body?.policy || body);
    const updatedAt = new Date().toISOString();
    const updatedBy =
      user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    await DataService.ensureCollectionTableExists('attendanceSettings');
    await DataService.setDoc('attendanceSettings', 'policy', {
      policy,
      updatedAt,
      updatedBy,
    });
    invalidateAttendancePolicyCache();
    DataService.invalidateCache('attendanceSettings');
    publishRealtimeEvent('attendanceSettings', 'policy', 'update');

    return NextResponse.json({
      success: true,
      policy,
      updatedAt,
      updatedBy,
    });
  } catch (error: any) {
    console.error('[Attendance Settings POST] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to save attendance settings' }, { status: 500 });
  }
}
