import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { COOKIE_NAME, clearedSessionCookieOptions } from '@/lib/session-cookie';

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crest_session')?.value;
    if (token) {
      const payload = await verifySessionToken(token);
      if (payload?.uid) {
        await db.user.update({
          where: { id: payload.uid },
          data: { fcmToken: null },
        }).catch(() => {});
      }
    }
  } catch {
    // ignore errors during logout cleanup
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE_NAME, '', clearedSessionCookieOptions());
  return response;
}
