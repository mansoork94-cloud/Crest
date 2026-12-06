import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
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

function serializeUserProfile(user: any) {
  return {
    uid: user.id,
    email: user.email,
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    displayName:
      user.displayName ||
      `${user.firstName || ''} ${user.lastName || ''}`.trim() ||
      user.email,
    photoURL: user.photoURL || null,
    signatureURL: user.signatureURL || null,
    phoneNumber: user.phoneNumber || '',
    staffId: user.staffId || '',
    emiratesId: user.emiratesId || '',
    jobTitle: user.jobTitle || '',
    dateOfBirth: user.dateOfBirth || '',
    gender: user.gender || '',
    jobType: user.jobType || '',
    joinDate: user.joinDate || '',
    role: user.role,
    status: user.status,
    dutyStatus: user.dutyStatus || 'on-duty',
  };
}

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ profile: serializeUserProfile(user) });
  } catch (error: any) {
    console.error('[Profile GET] Error:', error);
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const updates: Record<string, any> = {};

    const cleanOptional = (val: any) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const s = String(val).trim();
      return s.length > 0 ? s : null;
    };

    if (body.firstName !== undefined) updates.firstName = cleanOptional(body.firstName);
    if (body.lastName !== undefined) updates.lastName = cleanOptional(body.lastName);
    if (body.phoneNumber !== undefined) updates.phoneNumber = cleanOptional(body.phoneNumber);
    if (body.emiratesId !== undefined) updates.emiratesId = cleanOptional(body.emiratesId);
    if (body.dateOfBirth !== undefined) updates.dateOfBirth = cleanOptional(body.dateOfBirth);
    if (body.gender !== undefined) updates.gender = cleanOptional(body.gender);
    if (body.photoURL !== undefined) updates.photoURL = cleanOptional(body.photoURL);
    if (body.signatureURL !== undefined) updates.signatureURL = cleanOptional(body.signatureURL);

    // Keep displayName synced when firstName/lastName change
    const nextFirst = updates.firstName !== undefined ? updates.firstName : user.firstName;
    const nextLast = updates.lastName !== undefined ? updates.lastName : user.lastName;
    const combined = `${nextFirst || ''} ${nextLast || ''}`.trim();
    if (body.displayName && String(body.displayName).trim()) {
      updates.displayName = String(body.displayName).trim();
    } else if (combined) {
      updates.displayName = combined;
    }

    const updated = await db.user.update({
      where: { id: user.id },
      data: updates,
    });

    DataService.invalidateCache('users');
    publishRealtimeEvent('users', user.id, 'update');

    return NextResponse.json({ ok: true, profile: serializeUserProfile(updated) });
  } catch (error: any) {
    console.error('[Profile PATCH] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to update profile' }, { status: 500 });
  }
}
