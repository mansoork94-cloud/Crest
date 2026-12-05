import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { getZktecoState, processZktecoAttLog } from '@/lib/zkteco-adms';

async function requireAdminOrManager() {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.uid) return null;
  const user = await db.user.findUnique({ where: { id: payload.uid } });
  if (!user || !['admin', 'manager'].includes(user.role)) return null;
  return user;
}

export async function GET() {
  const user = await requireAdminOrManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const state = await getZktecoState();
  const staff = await db.user.findMany({
    where: { status: 'active' },
    select: { id: true, displayName: true, email: true, staffId: true, role: true },
    orderBy: { displayName: 'asc' },
  });

  return NextResponse.json({
    devices: Object.values(state.devices),
    logs: state.logs,
    staffWithId: staff.filter((s) => Boolean(s.staffId?.trim())).length,
    totalActiveStaff: staff.length,
  });
}

export async function POST(request: Request) {
  const user = await requireAdminOrManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const pin = String(body?.pin || '').trim();
  const statusCode = String(body?.statusCode || '0').trim();
  const sn = String(body?.sn || 'SIMULATOR-01').trim();
  if (!pin) {
    return NextResponse.json({ error: 'Employee PIN / Staff ID is required' }, { status: 400 });
  }

  const now = new Date();
  const uaeMs = now.getTime() + 4 * 60 * 60 * 1000;
  const uaeStr = new Date(uaeMs).toISOString().slice(0, 19).replace('T', ' ');
  const rawLine = `${pin}\t${uaeStr}\t${statusCode}\t1\t0\t0`;
  const count = await processZktecoAttLog(sn, rawLine, '127.0.0.1');

  return NextResponse.json({ success: true, processed: count, punchTime: uaeStr });
}
