import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { parseStoredPushTokens, serializePushTokens } from '@/lib/fcm';
import { COOKIE_NAME, clearedSessionCookieOptions } from '@/lib/session-cookie';

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crest_session')?.value;
    if (token) {
      const payload = await verifySessionToken(token);
      if (payload?.uid) {
        const body = await request.json().catch(() => null);
        const fcmTokenToRemove =
          typeof body?.fcmToken === 'string' ? body.fcmToken.trim() : '';

        if (fcmTokenToRemove) {
          const user = await db.user.findUnique({
            where: { id: payload.uid },
            select: { fcmToken: true },
          });
          const remaining = parseStoredPushTokens(user?.fcmToken).filter(
            (t) => t !== fcmTokenToRemove
          );
          await db.user
            .update({
              where: { id: payload.uid },
              data: { fcmToken: serializePushTokens(remaining) },
            })
            .catch(() => {});
        } else if (body?.clearAllPushTokens === true) {
          await db.user
            .update({
              where: { id: payload.uid },
              data: { fcmToken: null },
            })
            .catch(() => {});
        }
      }
    }
  } catch {
    // ignore errors during logout cleanup
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE_NAME, '', clearedSessionCookieOptions());
  return response;
}
