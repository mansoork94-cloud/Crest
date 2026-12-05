import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

export interface ZktecoDeviceInfo {
  sn: string;
  ip: string;
  lastSeenAt: string;
  totalPunches: number;
  lastTable?: string;
  name?: string;
  location?: string;
  branch?: string;
}

export interface ZktecoPunchLog {
  id: string;
  sn: string;
  pin: string;
  punchTime: string;
  statusCode: string;
  matchedUserName?: string | null;
  matchedUserId?: string | null;
  action: 'check-in' | 'check-out' | 'ignored-duplicate' | 'unmatched-pin';
  receivedAt: string;
}

export interface ZktecoCommand {
  id: string;
  sn: string;
  command: string;
  label: string;
  status: 'pending' | 'sent' | 'ok' | 'error';
  returnCode?: string;
  createdAt: string;
  sentAt?: string;
  completedAt?: string;
}

export interface ZktecoDeviceUser {
  pin: string;
  name: string;
  privilege: string;
  card: string;
  updatedAt: string;
}

export interface ZktecoStateDoc {
  id: string;
  devices: Record<string, ZktecoDeviceInfo>;
  logs: ZktecoPunchLog[];
  commands: ZktecoCommand[];
  deviceUsers: Record<string, ZktecoDeviceUser[]>;
}

const STATE_DOC_ID = 'zkteco-adms-state';
const META_DOC_ID = 'zkteco-device-meta';

interface ZktecoDeviceMeta {
  name?: string;
  location?: string;
  branch?: string;
}

async function getZktecoDeviceMetaMap(): Promise<Record<string, ZktecoDeviceMeta>> {
  DataService.invalidateCache('systemSettings');
  const doc = await DataService.getDoc('systemSettings', META_DOC_ID).catch(() => null);
  return (doc?.meta && typeof doc.meta === 'object' ? doc.meta : {}) as Record<string, ZktecoDeviceMeta>;
}

async function saveZktecoDeviceMetaMap(meta: Record<string, ZktecoDeviceMeta>) {
  await DataService.ensureCollectionTableExists('systemSettings');
  await DataService.createDoc('systemSettings', {
    id: META_DOC_ID,
    meta,
  });
  DataService.invalidateCache('systemSettings');
}

export async function getZktecoState(): Promise<ZktecoStateDoc> {
  DataService.invalidateCache('systemSettings');
  const [doc, metaMap] = await Promise.all([
    DataService.getDoc('systemSettings', STATE_DOC_ID).catch(() => null),
    getZktecoDeviceMetaMap(),
  ]);
  const rawDevices = (doc?.devices && typeof doc.devices === 'object' ? doc.devices : {}) as Record<
    string,
    ZktecoDeviceInfo
  >;
  const devices: Record<string, ZktecoDeviceInfo> = {};
  for (const [sn, dev] of Object.entries(rawDevices)) {
    const m = metaMap[sn];
    devices[sn] = {
      ...dev,
      name: m?.name ?? dev.name,
      location: m?.location ?? dev.location,
      branch: m?.branch ?? dev.branch,
    };
  }
  return {
    id: STATE_DOC_ID,
    devices,
    logs: Array.isArray(doc?.logs) ? doc.logs : [],
    commands: Array.isArray(doc?.commands) ? doc.commands : [],
    deviceUsers: (doc?.deviceUsers && typeof doc.deviceUsers === 'object' ? doc.deviceUsers : {}) as Record<
      string,
      ZktecoDeviceUser[]
    >,
  };
}

async function saveZktecoState(state: ZktecoStateDoc) {
  await DataService.ensureCollectionTableExists('systemSettings');
  await DataService.createDoc('systemSettings', {
    id: STATE_DOC_ID,
    devices: state.devices,
    logs: state.logs.slice(0, 60),
    commands: state.commands.slice(0, 80),
    deviceUsers: state.deviceUsers,
  });
}

export async function recordZktecoHeartbeat(sn: string, ip: string, lastTable?: string) {
  if (!sn) return;
  const state = await getZktecoState();
  const prev = state.devices[sn];
  state.devices[sn] = {
    ...prev,
    sn,
    ip: ip || prev?.ip || 'unknown',
    lastSeenAt: new Date().toISOString(),
    totalPunches: prev?.totalPunches || 0,
    lastTable: lastTable || prev?.lastTable,
  };
  await saveZktecoState(state);
}

function normalizePin(pin: string): string {
  return pin.trim().toLowerCase();
}

function stripLeadingZeros(pin: string): string {
  const s = pin.trim().replace(/^0+/, '');
  return s || '0';
}

function parseZktecoTimestamp(raw: string): { date: string; iso: string } | null {
  const trimmed = raw.trim();
  const m = trimmed.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  if (!m) return null;
  const date = m[1];
  const time = m[2];
  // ZKTeco UAE devices report local time (+04:00)
  const parsed = new Date(`${date}T${time}+04:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return { date, iso: parsed.toISOString() };
}

export async function processZktecoAttLog(sn: string, rawBody: string, ip: string) {
  const lines = rawBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const state = await getZktecoState();
  const users = await db.user.findMany({
    select: { id: true, staffId: true, displayName: true, firstName: true, lastName: true, email: true },
  });

  const findUserByPin = (pin: string) => {
    const norm = normalizePin(pin);
    const stripped = stripLeadingZeros(norm);
    return users.find((u) => {
      if (!u.staffId) return false;
      const uNorm = normalizePin(u.staffId);
      return uNorm === norm || stripLeadingZeros(uNorm) === stripped;
    });
  };

  let processedCount = 0;

  for (const line of lines) {
    // Standard ZKTeco ATTLOG line: PIN \t YYYY-MM-DD HH:MM:SS \t Status \t Verify \t WorkCode \t Reserved
    const parts = line.split('\t');
    if (parts.length < 2) continue;

    const pin = (parts[0] || '').trim();
    const rawTime = (parts[1] || '').trim();
    const statusCode = (parts[2] || '0').trim();
    if (!pin || !rawTime) continue;

    const parsedTime = parseZktecoTimestamp(rawTime);
    if (!parsedTime) continue;

    const matchedUser = findUserByPin(pin);
    const receivedAt = new Date().toISOString();
    const logId = `zk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (!matchedUser) {
      state.logs.unshift({
        id: logId,
        sn: sn || 'UNKNOWN',
        pin,
        punchTime: rawTime,
        statusCode,
        matchedUserName: null,
        matchedUserId: null,
        action: 'unmatched-pin',
        receivedAt,
      });
      processedCount++;
      continue;
    }

    const userName =
      matchedUser.displayName ||
      `${matchedUser.firstName || ''} ${matchedUser.lastName || ''}`.trim() ||
      matchedUser.email;

    const existing = await db.timeAttendance.findFirst({
      where: { userId: matchedUser.id, date: parsedTime.date },
      orderBy: { createdAt: 'desc' },
    });

    let action: ZktecoPunchLog['action'] = 'check-in';

    if (!existing) {
      await db.timeAttendance.create({
        data: {
          userId: matchedUser.id,
          date: parsedTime.date,
          checkInTime: parsedTime.iso,
        },
      });
      action = 'check-in';
    } else {
      const checkInMs = new Date(existing.checkInTime).getTime();
      const punchMs = new Date(parsedTime.iso).getTime();
      const diffMinutes = (punchMs - checkInMs) / 60000;

      if (statusCode === '1' || statusCode === '5' || diffMinutes >= 2) {
        await db.timeAttendance.update({
          where: { id: existing.id },
          data: { checkOutTime: parsedTime.iso },
        });
        action = 'check-out';
      } else {
        action = 'ignored-duplicate';
      }
    }

    state.logs.unshift({
      id: logId,
      sn: sn || 'UNKNOWN',
      pin,
      punchTime: rawTime,
      statusCode,
      matchedUserName: userName,
      matchedUserId: matchedUser.id,
      action,
      receivedAt,
    });
    processedCount++;
  }

  const prevDev = state.devices[sn || 'UNKNOWN'];
  state.devices[sn || 'UNKNOWN'] = {
    ...prevDev,
    sn: sn || 'UNKNOWN',
    ip: ip || prevDev?.ip || 'unknown',
    lastSeenAt: new Date().toISOString(),
    totalPunches: (prevDev?.totalPunches || 0) + processedCount,
    lastTable: 'ATTLOG',
  };

  await saveZktecoState(state);
  if (processedCount > 0) {
    DataService.invalidateCache('timeAttendance');
    publishRealtimeEvent('timeAttendance', undefined, 'sync');
  }

  return processedCount;
}

export function buildPushUserCommand(
  pin: string,
  name: string,
  privilege = '0',
  card = '',
  password = ''
): string {
  const safeName = name.replace(/[\t\r\n]/g, ' ').trim().slice(0, 24);
  const safePin = pin.replace(/[\t\r\n]/g, '').trim();
  const safeCard = card.replace(/[\t\r\n]/g, '').trim();
  const safePass = password.replace(/[\t\r\n]/g, '').trim();
  return `DATA UPDATE USERINFO PIN=${safePin}\tName=${safeName}\tPri=${privilege}\tPasswd=${safePass}\tCard=${safeCard}\tGrp=1\tTZ=0000000100000000`;
}

export function buildDeleteUserCommand(pin: string): string {
  const safePin = pin.replace(/[\t\r\n]/g, '').trim();
  return `DATA DELETE USERINFO PIN=${safePin}`;
}

export function buildDownloadUsersCommand(): string {
  return 'DATA QUERY USERINFO';
}

export async function queueZktecoCommand(sn: string, command: string, label: string): Promise<ZktecoCommand> {
  const state = await getZktecoState();
  const cmdId = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const entry: ZktecoCommand = {
    id: cmdId,
    sn: sn.trim(),
    command,
    label,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  state.commands.unshift(entry);
  await saveZktecoState(state);
  return entry;
}

export async function popPendingCommandsForDevice(sn: string): Promise<ZktecoCommand[]> {
  if (!sn) return [];
  const state = await getZktecoState();
  const pending = state.commands.filter((c) => c.sn === sn && c.status === 'pending').slice(0, 10);
  if (pending.length === 0) return [];

  const now = new Date().toISOString();
  const pendingIds = new Set(pending.map((c) => c.id));
  state.commands = state.commands.map((c) =>
    pendingIds.has(c.id) ? { ...c, status: 'sent', sentAt: now } : c
  );
  await saveZktecoState(state);
  return pending;
}

export async function recordZktecoCommandResult(sn: string, rawBody: string) {
  const lines = rawBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return;

  const state = await getZktecoState();
  let changed = false;
  const now = new Date().toISOString();

  for (const line of lines) {
    // Format: ID=123456&Return=0&CMD=DATA
    const params = new URLSearchParams(line);
    const id = params.get('ID') || params.get('id');
    const ret = params.get('Return') ?? params.get('return');
    if (!id) continue;

    state.commands = state.commands.map((c) => {
      if (c.id === id && (!sn || c.sn === sn)) {
        changed = true;
        return {
          ...c,
          status: ret === '0' ? 'ok' : 'error',
          returnCode: ret ?? '',
          completedAt: now,
        };
      }
      return c;
    });
  }

  if (changed) {
    await saveZktecoState(state);
  }
}

export async function processZktecoUserUpload(sn: string, rawBody: string, ip: string): Promise<number> {
  const lines = rawBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const state = await getZktecoState();
  const deviceSn = sn || 'UNKNOWN';
  const existingList = Array.isArray(state.deviceUsers[deviceSn]) ? [...state.deviceUsers[deviceSn]] : [];
  const byPin = new Map<string, ZktecoDeviceUser>();
  for (const u of existingList) {
    byPin.set(u.pin, u);
  }

  let count = 0;
  const now = new Date().toISOString();

  for (const line of lines) {
    // Handles: "USER PIN=101\tName=John\tPri=0\tPasswd=\tCard=..." or "PIN=101\tName=John..."
    const cleaned = line.startsWith('USER ') ? line.slice(5) : line;
    if (!cleaned.includes('PIN=')) continue;

    const fields: Record<string, string> = {};
    for (const part of cleaned.split('\t')) {
      const idx = part.indexOf('=');
      if (idx > 0) {
        const key = part.slice(0, idx).trim().toUpperCase();
        const val = part.slice(idx + 1).trim();
        fields[key] = val;
      }
    }

    const pin = fields['PIN'];
    if (!pin) continue;

    byPin.set(pin, {
      pin,
      name: fields['NAME'] || '',
      privilege: fields['PRI'] || '0',
      card: fields['CARD'] || '',
      updatedAt: now,
    });
    count++;
  }

  state.deviceUsers[deviceSn] = Array.from(byPin.values()).sort((a, b) =>
    a.pin.localeCompare(b.pin, undefined, { numeric: true })
  );

  const prevDev = state.devices[deviceSn];
  state.devices[deviceSn] = {
    ...prevDev,
    sn: deviceSn,
    ip: ip || prevDev?.ip || 'unknown',
    lastSeenAt: now,
    totalPunches: prevDev?.totalPunches || 0,
    lastTable: 'USERINFO',
  };

  await saveZktecoState(state);
  return count;
}

export async function updateZktecoDevice(
  sn: string,
  name: string,
  location: string,
  branch = ''
): Promise<ZktecoDeviceInfo | null> {
  const key = sn.trim();
  if (!key) return null;
  const [state, metaMap] = await Promise.all([getZktecoState(), getZktecoDeviceMetaMap()]);
  const prev = state.devices[key];
  if (!prev) return null;

  metaMap[key] = {
    name: name.trim(),
    location: location.trim(),
    branch: branch.trim(),
  };
  await saveZktecoDeviceMetaMap(metaMap);

  return {
    ...prev,
    name: name.trim(),
    location: location.trim(),
    branch: branch.trim(),
  };
}

export async function deleteZktecoDevice(sn: string): Promise<boolean> {
  const key = sn.trim();
  if (!key) return false;
  const [state, metaMap] = await Promise.all([getZktecoState(), getZktecoDeviceMetaMap()]);
  if (!state.devices[key]) return false;
  delete state.devices[key];
  delete state.deviceUsers[key];
  delete metaMap[key];
  await Promise.all([saveZktecoState(state), saveZktecoDeviceMetaMap(metaMap)]);
  return true;
}

export async function syncUserToBranchDevices(user: {
  staffId?: string | null;
  displayName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  role?: string | null;
  branch?: string | null;
  status?: string | null;
}): Promise<number> {
  const staffId = String(user?.staffId || '').trim();
  const branch = String(user?.branch || '').trim();
  if (!staffId || !branch) return 0;
  if (user?.status && user.status !== 'active') return 0;

  const state = await getZktecoState();
  const normBranch = branch.toLowerCase();
  const matchingDevices = Object.values(state.devices).filter(
    (d) => (d.branch || '').trim().toLowerCase() === normBranch
  );
  if (matchingDevices.length === 0) return 0;

  const name =
    String(user?.displayName || '').trim() ||
    `${user?.firstName || ''} ${user?.lastName || ''}`.trim() ||
    String(user?.email || staffId);
  const privilege = user?.role === 'admin' ? '14' : '0';
  const cmdStr = buildPushUserCommand(staffId, name, privilege);

  let queued = 0;
  for (const dev of matchingDevices) {
    await queueZktecoCommand(dev.sn, cmdStr, `Auto-Push ${staffId} (${name}) [${branch}]`);
    queued++;
  }
  return queued;
}
