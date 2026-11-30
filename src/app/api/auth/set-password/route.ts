import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { hashPassword, verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crest_session')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 });
    }

    const payload = await verifySessionToken(token);
    if (!payload) {
      return NextResponse.json({ error: 'Invalid or expired session.' }, { status: 401 });
    }

    const caller = (await DataService.getUserById(payload.uid))
      || (payload.email ? await DataService.getUserByEmail(payload.email) : null);
    if (!caller || caller.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden. Only administrators can set user passwords.' }, { status: 403 });
    }

    const body = await request.json();
    const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    const userIds = Array.isArray(body?.userIds)
      ? body.userIds.filter((id: any): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
    const applyToAll = Boolean(body?.applyToAll);
    const excludeSelf = body?.excludeSelf !== false;
    const excludeAdmins = Boolean(body?.excludeAdmins);
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters long.' }, { status: 400 });
    }

    // Mode 1: Change password for ALL users
    if (applyToAll) {
      const passwordHash = await hashPassword(newPassword);
      const whereClause: any = {};
      if (excludeAdmins) {
        whereClause.role = { not: 'admin' };
      } else if (excludeSelf) {
        whereClause.id = { not: caller.id };
      }

      const result = await db.user.updateMany({
        where: whereClause,
        data: { passwordHash, updatedAt: new Date() },
      });
      DataService.invalidateCache('users');

      return NextResponse.json({
        success: true,
        updatedCount: result.count,
        message: `Password updated for ${result.count} user account(s).`,
      });
    }

    // Mode 2: Change password for selected list of users
    if (userIds.length > 0) {
      const passwordHash = await hashPassword(newPassword);
      const result = await db.user.updateMany({
        where: { id: { in: userIds } },
        data: { passwordHash, updatedAt: new Date() },
      });
      DataService.invalidateCache('users');

      return NextResponse.json({
        success: true,
        updatedCount: result.count,
        message: `Password updated for ${result.count} selected user account(s).`,
      });
    }

    // Mode 3: Single user
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
    }

    const targetUser = await DataService.getUserById(userId);
    if (!targetUser) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    const updated = await DataService.updateDoc('users', userId, {
      password: newPassword,
      updatedAt: new Date().toISOString(),
    });

    if (!updated) {
      return NextResponse.json({ error: 'Failed to update password.' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      updatedCount: 1,
      message: `Password updated successfully for ${targetUser.displayName || targetUser.email}.`,
    });
  } catch (error: any) {
    console.error('Admin set-password error:', error);
    return NextResponse.json({ error: error?.message || 'Internal server error' }, { status: 500 });
  }
}
