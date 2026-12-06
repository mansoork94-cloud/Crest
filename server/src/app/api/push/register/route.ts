import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { parseStoredPushTokens, serializePushTokens } from '@/lib/fcm';

async function resolveSessionUid(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  return payload?.uid || null;
}

export async function POST(request: Request) {
  try {
    const uid = await resolveSessionUid();
    if (!uid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const fcmToken = body?.fcmToken;
    const keepOtherAccounts = Boolean(body?.keepOtherAccounts);
    const remove = Boolean(body?.remove);

    if (!fcmToken || typeof fcmToken !== 'string') {
      return NextResponse.json({ error: 'fcmToken is required' }, { status: 400 });
    }

    const cleanToken = fcmToken.trim();
    if (
      cleanToken.startsWith('ExponentPushToken[') ||
      cleanToken.startsWith('ExpoPushToken[')
    ) {
      return NextResponse.json({ error: 'Only Firebase FCM tokens are accepted' }, { status: 400 });
    }

    const currentUser = await db.user.findUnique({
      where: { id: uid },
      select: { fcmToken: true },
    });

    if (remove) {
      const remaining = parseStoredPushTokens(currentUser?.fcmToken).filter(
        (t) => t !== cleanToken
      );
      await db.user.update({
        where: { id: uid },
        data: { fcmToken: serializePushTokens(remaining) },
      });
      return NextResponse.json({ ok: true, removed: true, count: remaining.length });
    }

    // Legacy single-account cleanup: only strip from other users when caller doesn't opt into multi-account
    if (!keepOtherAccounts) {
      const otherUsers = await db.user.findMany({
        where: {
          id: { not: uid },
          fcmToken: { contains: cleanToken },
        },
        select: { id: true, fcmToken: true },
      });

      await Promise.all(
        otherUsers.map((other) => {
          const remaining = parseStoredPushTokens(other.fcmToken).filter((t) => t !== cleanToken);
          return db.user.update({
            where: { id: other.id },
            data: { fcmToken: serializePushTokens(remaining) },
          });
        })
      );
    }

    const existingTokens = parseStoredPushTokens(currentUser?.fcmToken).filter(
      (t) => t !== cleanToken
    );
    const updatedTokens = [...existingTokens, cleanToken];

    await db.user.update({
      where: { id: uid },
      data: { fcmToken: serializePushTokens(updatedTokens) },
    });

    return NextResponse.json({ ok: true, count: updatedTokens.length });
  } catch (error: any) {
    console.error('Push token register error:', error);
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const uid = await resolveSessionUid();
    if (!uid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const cleanToken = typeof body?.fcmToken === 'string' ? body.fcmToken.trim() : '';
    if (!cleanToken) {
      return NextResponse.json({ error: 'fcmToken is required' }, { status: 400 });
    }

    const currentUser = await db.user.findUnique({
      where: { id: uid },
      select: { fcmToken: true },
    });
    const remaining = parseStoredPushTokens(currentUser?.fcmToken).filter(
      (t) => t !== cleanToken
    );
    await db.user.update({
      where: { id: uid },
      data: { fcmToken: serializePushTokens(remaining) },
    });

    return NextResponse.json({ ok: true, count: remaining.length });
  } catch (error: any) {
    console.error('Push token unregister error:', error);
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}
