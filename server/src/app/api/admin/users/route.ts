import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomUUID } from 'crypto';
import { verifySessionToken, hashPassword } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { getRoleModulePermission, mergeWithDefaultMatrix } from '@/lib/permissions';
import { syncUserToBranchDevices } from '@/lib/zkteco-adms';
import { generateNextStaffId } from '@/lib/staff-id-server';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

async function getAuthorizedUserManager() {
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

  if (user.role === 'admin') return user;

  const permDoc = await DataService.getDoc('rolePermissions', 'matrix').catch(() => null);
  const matrix = mergeWithDefaultMatrix(permDoc?.matrix || permDoc);
  const mobilePerm = getRoleModulePermission(matrix, user.role, 'mobile_user_management');
  const webPerm = getRoleModulePermission(matrix, user.role, 'users');

  if (mobilePerm === 'none' && webPerm !== 'full') return null;
  return user;
}

const VALID_ROLES = new Set([
  'admin',
  'hr',
  'manager',
  'supervisor',
  'project staff',
  'storekeeper',
  'office-staff',
  'sales',
  'client',
]);

export async function POST(request: Request) {
  try {
    const actor = await getAuthorizedUserManager();
    if (!actor) {
      return NextResponse.json({ error: 'User management permission required.' }, { status: 403 });
    }

    const body = await request.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '').trim();
    const inputFirst = String(body.firstName || '').trim();
    const inputLast = String(body.lastName || '').trim();
    const combinedInput = `${inputFirst} ${inputLast}`.trim();
    const displayName = String(body.displayName || combinedInput).trim();
    const phoneNumber = String(body.phoneNumber || '').trim();
    const rawStaffId = String(body.staffId || '').trim();
    const staffId = rawStaffId || (await generateNextStaffId());
    const branch = String(body.branch || '').trim();
    const roleRaw = String(body.role || 'project staff').trim().toLowerCase();
    const role = VALID_ROLES.has(roleRaw) ? roleRaw : 'project staff';
    const statusRaw = String(body.status || 'active').trim().toLowerCase();
    const status = ['active', 'inactive', 'disabled'].includes(statusRaw) ? statusRaw : 'active';

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'A valid email address is required.' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters.' }, { status: 400 });
    }
    if (!displayName) {
      return NextResponse.json({ error: 'First name / Display name is required.' }, { status: 400 });
    }

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: 'A user with this email already exists.' }, { status: 409 });
    }

    const nameParts = displayName.split(/\s+/);
    const firstName = inputFirst || nameParts[0] || displayName;
    const lastName = inputLast || (inputFirst ? '' : nameParts.slice(1).join(' '));
    const passwordHash = await hashPassword(password);

    const created = await db.user.create({
      data: {
        id: randomUUID(),
        email,
        passwordHash,
        firstName,
        lastName,
        displayName,
        phoneNumber: phoneNumber || null,
        staffId: staffId || null,
        role,
        status,
        dutyStatus: 'on-duty',
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        phoneNumber: true,
        staffId: true,
        role: true,
        status: true,
      },
    });

    if (branch) {
      await db.$executeRawUnsafe('UPDATE `User` SET `branch` = ? WHERE `id` = ?', branch, created.id).catch(() => {});
    }
    DataService.invalidateCache('users');

    const zktecoQueued = await syncUserToBranchDevices({
      staffId: staffId || null,
      displayName,
      firstName,
      lastName,
      email,
      role,
      branch: branch || null,
      status,
    }).catch(() => 0);

    publishRealtimeEvent('users', created.id, 'create');
    return NextResponse.json({ data: { uid: created.id, ...created, branch: branch || null }, zktecoQueued }, { status: 201 });
  } catch (error: any) {
    console.error('[Admin Users POST] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to create user' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await getAuthorizedUserManager();
    if (!actor) {
      return NextResponse.json({ error: 'User management permission required.' }, { status: 403 });
    }

    const body = await request.json();
    const uid = String(body.uid || body.id || '').trim();
    if (!uid) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
    }

    const existing = await db.user.findUnique({ where: { id: uid } });
    if (!existing) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    const updates: Record<string, any> = {};
    if (typeof body.displayName === 'string' && body.displayName.trim()) {
      const dn = body.displayName.trim();
      const parts = dn.split(/\s+/);
      updates.displayName = dn;
      updates.firstName = parts[0] || dn;
      updates.lastName = parts.slice(1).join(' ');
    }
    if (typeof body.phoneNumber === 'string') {
      updates.phoneNumber = body.phoneNumber.trim() || null;
    }
    if (typeof body.staffId === 'string') {
      updates.staffId = body.staffId.trim() || null;
    }
    const hasBranch = typeof body.branch === 'string';
    const branchVal = hasBranch ? (body.branch.trim() || null) : undefined;
    if (typeof body.role === 'string') {
      const r = body.role.trim().toLowerCase();
      if (VALID_ROLES.has(r)) updates.role = r;
    }
    if (typeof body.status === 'string') {
      const s = body.status.trim().toLowerCase();
      if (['active', 'inactive', 'disabled'].includes(s)) updates.status = s;
    }
    if (typeof body.password === 'string' && body.password.trim().length >= 6) {
      updates.passwordHash = await hashPassword(body.password.trim());
    }

    const updated = await db.user.update({
      where: { id: uid },
      data: updates,
      select: {
        id: true,
        email: true,
        displayName: true,
        phoneNumber: true,
        staffId: true,
        role: true,
        status: true,
      },
    });

    if (hasBranch) {
      await db.$executeRawUnsafe('UPDATE `User` SET `branch` = ? WHERE `id` = ?', branchVal, uid).catch(() => {});
    }
    DataService.invalidateCache('users');

    const refreshed = await DataService.getUserById(uid).catch(() => null);
    await syncUserToBranchDevices((refreshed || { ...updated, branch: branchVal }) as any).catch(() => 0);

    publishRealtimeEvent('users', updated.id, 'update');
    return NextResponse.json({ data: { uid: updated.id, ...updated, branch: branchVal ?? (refreshed as any)?.branch ?? null } });
  } catch (error: any) {
    console.error('[Admin Users PATCH] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to update user' }, { status: 500 });
  }
}
