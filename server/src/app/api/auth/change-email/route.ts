import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createSessionToken, verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

    const caller =
      (await DataService.getUserById(payload.uid)) ||
      (payload.email ? await DataService.getUserByEmail(payload.email) : null);
    if (!caller || caller.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden. Only administrators can change user email addresses.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    const rawEmail = typeof body?.newEmail === 'string' ? body.newEmail.trim().toLowerCase() : '';

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
    }
    if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    const targetUser = await db.user.findUnique({ where: { id: userId } });
    if (!targetUser) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    if (targetUser.email.toLowerCase() === rawEmail) {
      return NextResponse.json({
        success: true,
        email: targetUser.email,
        message: 'Email address is unchanged.',
      });
    }

    const existingWithEmail = await db.user.findUnique({ where: { email: rawEmail } });
    if (existingWithEmail && existingWithEmail.id !== userId) {
      return NextResponse.json(
        { error: `Email "${rawEmail}" is already in use by another account.` },
        { status: 409 }
      );
    }

    const updated = await db.user.update({
      where: { id: userId },
      data: {
        email: rawEmail,
        updatedAt: new Date(),
      },
    });

    DataService.invalidateCache('users');
    publishRealtimeEvent('users', userId, 'update');

    const response = NextResponse.json({
      success: true,
      email: updated.email,
      message: `Email updated to ${updated.email} for ${updated.displayName || updated.email}.`,
    });

    // If admin updated their own login email, refresh session cookie so they stay logged in
    if (caller.id === userId) {
      const refreshedToken = await createSessionToken({
        uid: updated.id,
        email: updated.email,
        role: updated.role,
      });
      response.cookies.set('crest_session', refreshedToken, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return response;
  } catch (error: any) {
    console.error('Admin change-email error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update email address.' },
      { status: 500 }
    );
  }
}
