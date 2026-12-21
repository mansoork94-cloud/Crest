import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  buildCheckHeartbeatCommand,
  buildDeleteUserCommand,
  buildDownloadUsersCommand,
  buildPushUserCommand,
  buildRebootCommand,
  buildSyncTimeCommand,
  clearZktecoDeviceUsers,
  getDeviceTimezoneOffset,
  deleteZktecoDevice,
  getZktecoState,
  processZktecoAttLog,
  queueZktecoCommand,
  syncBranchUsersToDevice,
  updateZktecoDevice,
  updateZktecoDeviceUserPrivilege,
} from '@/lib/zkteco-adms';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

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

  const [state, staff, company] = await Promise.all([
    getZktecoState(),
    db.$queryRawUnsafe<
      Array<{
        id: string;
        displayName: string | null;
        email: string;
        staffId: string | null;
        role: string;
        branch: string | null;
      }>
    >(
      'SELECT `id`, `displayName`, `email`, `staffId`, `role`, `branch` FROM `User` WHERE `status` = ? ORDER BY `displayName` ASC',
      'active'
    ),
    db.companyProfile.findFirst().catch(() => null),
  ]);

  const branchOptions: string[] = [];
  const mainLabel = company?.city
    ? `Main Branch (${company.city})`
    : 'Main Branch';
  branchOptions.push(mainLabel);

  const rawBranches = Array.isArray((company as any)?.branches) ? (company as any).branches : [];
  for (const b of rawBranches) {
    const bName = String(b?.name || '').trim();
    if (!bName) continue;
    const bCity = String(b?.city || '').trim();
    const label = bCity && !bName.toLowerCase().includes(bCity.toLowerCase()) ? `${bName} (${bCity})` : bName;
    if (!branchOptions.includes(label)) {
      branchOptions.push(label);
    }
  }

  return NextResponse.json({
    devices: Object.values(state.devices),
    logs: state.logs,
    commands: state.commands,
    deviceUsers: state.deviceUsers,
    staff,
    branches: branchOptions,
    staffWithId: staff.filter((s) => Boolean(s.staffId?.trim())).length,
    totalActiveStaff: staff.length,
  });
}

export async function POST(request: Request) {
  const user = await requireAdminOrManager();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const action = String(body?.action || 'simulate').trim();

  if (action === 'update-device') {
    const sn = String(body?.sn || '').trim();
    const name = String(body?.name || '').trim();
    const location = String(body?.location || '').trim();
    const branch = String(body?.branch || '').trim();
    if (!sn) {
      return NextResponse.json({ error: 'Device SN is required' }, { status: 400 });
    }
    const updated = await updateZktecoDevice(sn, name, location, branch);
    if (!updated) {
      return NextResponse.json({ error: 'Device not found' }, { status: 404 });
    }
    publishRealtimeEvent('zkteco', sn, 'update');
    return NextResponse.json({ success: true, device: updated });
  }

  if (action === 'delete-device') {
    const sn = String(body?.sn || '').trim();
    if (!sn) {
      return NextResponse.json({ error: 'Device SN is required' }, { status: 400 });
    }
    await deleteZktecoDevice(sn);
    publishRealtimeEvent('zkteco', sn, 'delete');
    return NextResponse.json({ success: true });
  }

  if (action === 'push-user') {
    const sn = String(body?.sn || '').trim();
    const pin = String(body?.pin || '').trim();
    const name = String(body?.name || '').trim();
    const privilege = String(body?.privilege || '0').trim();
    const card = String(body?.card || '').trim();
    if (!sn || !pin || !name) {
      return NextResponse.json({ error: 'Device SN, PIN, and Name are required' }, { status: 400 });
    }
    const cmdStr = buildPushUserCommand(pin, name, privilege, card);
    const cmd = await queueZktecoCommand(sn, cmdStr, `Push User ${pin} (${name})`);
    publishRealtimeEvent('zkteco', sn, 'update');
    return NextResponse.json({ success: true, command: cmd });
  }

  if (action === 'set-user-role') {
    const sn = String(body?.sn || '').trim();
    const pin = String(body?.pin || '').trim();
    const privilege = String(body?.privilege || '0').trim() === '14' ? '14' : '0';
    const fallbackName = String(body?.name || pin).trim();
    const fallbackCard = String(body?.card || '').trim();
    if (!sn || !pin) {
      return NextResponse.json({ error: 'Device SN and PIN are required' }, { status: 400 });
    }
    const existing = await updateZktecoDeviceUserPrivilege(sn, pin, privilege);
    const name = existing?.name || fallbackName || pin;
    const card = existing?.card || fallbackCard;
    const cmdStr = buildPushUserCommand(pin, name, privilege, card);
    const roleLabel = privilege === '14' ? 'Admin' : 'User';
    const cmd = await queueZktecoCommand(sn, cmdStr, `Set Role ${pin} (${name}) → ${roleLabel}`);
    publishRealtimeEvent('zkteco', sn, 'update');
    return NextResponse.json({ success: true, command: cmd, privilege });
  }

  if (action === 'delete-user') {
    const sn = String(body?.sn || '').trim();
    const pin = String(body?.pin || '').trim();
    if (!sn || !pin) {
      return NextResponse.json({ error: 'Device SN and PIN are required' }, { status: 400 });
    }
    const cmdStr = buildDeleteUserCommand(pin);
    const cmd = await queueZktecoCommand(sn, cmdStr, `Delete User ${pin}`);
    publishRealtimeEvent('zkteco', sn, 'update');
    return NextResponse.json({ success: true, command: cmd });
  }

  if (action === 'download-users' || action === 'sync-latest-users') {
    const sn = String(body?.sn || '').trim();
    if (!sn) {
      return NextResponse.json({ error: 'Device SN is required' }, { status: 400 });
    }
    const replace = action === 'sync-latest-users' || body?.replace === true;
    if (replace) {
      await clearZktecoDeviceUsers(sn);
    }
    const cmdStr = buildDownloadUsersCommand();
    const cmd = await queueZktecoCommand(
      sn,
      cmdStr,
      replace ? `Update Latest Users from ${sn}` : `Download Users from ${sn}`
    );
    publishRealtimeEvent('zkteco', sn, 'update');
    return NextResponse.json({ success: true, command: cmd, replaced: replace });
  }

  if (action === 'sync-branch-to-device') {
    const sn = String(body?.sn || '').trim();
    if (!sn) {
      return NextResponse.json({ error: 'Device SN is required' }, { status: 400 });
    }
    const result = await syncBranchUsersToDevice(sn);
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ success: true, ...result });
  }

  if (action === 'check-heartbeat') {
    const sn = String(body?.sn || '').trim();
    if (!sn) {
      return NextResponse.json({ error: 'Device SN is required' }, { status: 400 });
    }
    const requestedAt = new Date().toISOString();
    const cmd = await queueZktecoCommand(sn, buildCheckHeartbeatCommand(), `Manual Heartbeat Check (${sn})`);
    publishRealtimeEvent('zkteco', sn, 'update');
    return NextResponse.json({ success: true, command: cmd, requestedAt });
  }

  if (action === 'reboot') {
    const sn = String(body?.sn || '').trim();
    if (!sn) {
      return NextResponse.json({ error: 'Device SN is required' }, { status: 400 });
    }
    const cmd = await queueZktecoCommand(sn, buildRebootCommand(), `Reboot Device (${sn})`);
    publishRealtimeEvent('zkteco', sn, 'update');
    return NextResponse.json({ success: true, command: cmd });
  }

  if (action === 'sync-time') {
    const sn = String(body?.sn || '').trim();
    if (!sn) {
      return NextResponse.json({ error: 'Device SN is required' }, { status: 400 });
    }
    const tzOffset = await getDeviceTimezoneOffset(sn);
    const cmd = await queueZktecoCommand(
      sn,
      buildSyncTimeCommand(tzOffset),
      `Sync Clock (${tzOffset}) on ${sn}`
    );
    publishRealtimeEvent('zkteco', sn, 'update');
    return NextResponse.json({ success: true, command: cmd, tzOffset });
  }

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
