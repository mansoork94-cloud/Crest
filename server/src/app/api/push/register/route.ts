import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { parseStoredPushTokens, serializePushTokens } from '@/lib/fcm';

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crest_session')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const payload = await verifySessionToken(token);
    if (!payload?.uid) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    const { fcmToken } = await request.json();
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

    // Remove this device token from any previous user who was logged in on the same phone
    const otherUsers = await db.user.findMany({
      where: {
        id: { not: payload.uid },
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

    const currentUser = await db.user.findUnique({
      where: { id: payload.uid },
      select: { fcmToken: true },
    });

    const existingTokens = parseStoredPushTokens(currentUser?.fcmToken).filter(
      (t) => t !== cleanToken
    );
    const updatedTokens = [...existingTokens, cleanToken];

    await db.user.update({
      where: { id: payload.uid },
      data: { fcmToken: serializePushTokens(updatedTokens) },
    });

    return NextResponse.json({ ok: true, count: updatedTokens.length });
  } catch (error: any) {
    console.error('Push token register error:', error);
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}
