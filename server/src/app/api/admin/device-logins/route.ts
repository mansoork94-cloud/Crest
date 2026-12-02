import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { getDeviceLoginHistory, getLatestDeviceByUser } from '@/lib/device-logins';

async function getAuthorizedAdminOrManager() {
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
  const role = String(user.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'administrator' && role !== 'manager') return null;
  return user;
}

export async function GET(request: Request) {
  try {
    const actor = await getAuthorizedAdminOrManager();
    if (!actor) {
      return NextResponse.json({ error: 'Admin or Manager access required' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId')?.trim() || undefined;
    const limitParam = Number(searchParams.get('limit') || (userId ? 30 : 100));

    if (userId) {
      const history = await getDeviceLoginHistory(userId, limitParam);
      return NextResponse.json({ history, data: history });
    }

    const [latestByUser, recentLogins] = await Promise.all([
      getLatestDeviceByUser(),
      getDeviceLoginHistory(undefined, limitParam),
    ]);

    return NextResponse.json({
      latestByUser,
      recentLogins,
    });
  } catch (error: any) {
    console.error('[Device Logins GET] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load device logins' }, { status: 500 });
  }
}
