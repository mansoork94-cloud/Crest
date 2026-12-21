import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { publishRealtimeEvent } from '@/lib/realtime-bus';
import { sendFcmPushToUser } from '@/lib/fcm';
import { shouldSendNotificationToUser } from '@/lib/user-notification-prefs';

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
const HEARTBEAT_DB_INTERVAL_MS = 60_000;

interface ZktecoLiveCache {
  lastDbSyncMs: Record<string, number>;
  liveHeartbeat: Record<string, { ip: string; lastSeenAt: string; lastTable?: string }>;
  pendingHint: Record<string, boolean>;
}

const globalForZkteco = globalThis as unknown as {
  __crestZktecoCache?: ZktecoLiveCache;
};

function getLiveCache(): ZktecoLiveCache {
  if (!globalForZkteco.__crestZktecoCache) {
    globalForZkteco.__crestZktecoCache = {
      lastDbSyncMs: {},
      liveHeartbeat: {},
      pendingHint: {},
    };
  }
  return globalForZkteco.__crestZktecoCache;
}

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
  // Sequential reads avoid spawning extra simultaneous MySQL connections per request
  const doc = await DataService.getDoc('systemSettings', STATE_DOC_ID).catch(() => null);
  const metaMap = await getZktecoDeviceMetaMap();
  const liveCache = getLiveCache();
  const rawDevices = (doc?.devices && typeof doc.devices === 'object' ? doc.devices : {}) as Record<
    string,
    ZktecoDeviceInfo
  >;
  const devices: Record<string, ZktecoDeviceInfo> = {};
  for (const [sn, dev] of Object.entries(rawDevices)) {
    const m = metaMap[sn];
    const live = liveCache.liveHeartbeat[sn];
    const liveNewer =
      live?.lastSeenAt && (!dev.lastSeenAt || live.lastSeenAt > dev.lastSeenAt);
    devices[sn] = {
      ...dev,
      ...(liveNewer
        ? {
            ip: live.ip || dev.ip,
            lastSeenAt: live.lastSeenAt,
            lastTable: live.lastTable || dev.lastTable,
          }
        : {}),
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
  const key = sn.trim();
  if (!key) return;
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const cache = getLiveCache();

  cache.liveHeartbeat[key] = {
    ip: ip || cache.liveHeartbeat[key]?.ip || 'unknown',
    lastSeenAt: nowIso,
    lastTable: lastTable || cache.liveHeartbeat[key]?.lastTable,
  };

  // Skip DB write if we already persisted this device's heartbeat within the last 60s
  const lastSync = cache.lastDbSyncMs[key] || 0;
  if (lastTable === 'HEARTBEAT' && nowMs - lastSync < HEARTBEAT_DB_INTERVAL_MS) {
    return;
  }

  const state = await getZktecoState();
  const prev = state.devices[key];
  state.devices[key] = {
    ...prev,
    sn: key,
    ip: ip || prev?.ip || 'unknown',
    lastSeenAt: nowIso,
    totalPunches: prev?.totalPunches || 0,
    lastTable: lastTable || prev?.lastTable,
  };
  await saveZktecoState(state);
  cache.lastDbSyncMs[key] = nowMs;
}

/**
 * Combined, low-DB-load handler for /iclock/getrequest heartbeats.
 * Keeps lastSeenAt live in memory on every ~10s poll, but only touches MySQL
 * immediately when commands are queued or once every 60s per device.
 */
export async function handleZktecoGetRequest(sn: string, ip: string): Promise<ZktecoCommand[]> {
  const key = sn.trim();
  if (!key) return [];
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cache = getLiveCache();

  cache.liveHeartbeat[key] = {
    ip: ip || cache.liveHeartbeat[key]?.ip || 'unknown',
    lastSeenAt: nowIso,
    lastTable: 'HEARTBEAT',
  };

  const hasPendingHint = cache.pendingHint[key] === true;
  const lastSync = cache.lastDbSyncMs[key] || 0;
  if (!hasPendingHint && nowMs - lastSync < HEARTBEAT_DB_INTERVAL_MS) {
    return [];
  }

  const state = await getZktecoState();
  const prev = state.devices[key];
  state.devices[key] = {
    ...prev,
    sn: key,
    ip: ip || prev?.ip || 'unknown',
    lastSeenAt: nowIso,
    totalPunches: prev?.totalPunches || 0,
    lastTable: 'HEARTBEAT',
  };

  const allPendingForDevice = state.commands.filter((c) => c.sn === key && c.status === 'pending');
  const pending = allPendingForDevice.slice(0, 10);
  if (pending.length > 0) {
    const pendingIds = new Set(pending.map((c) => c.id));
    state.commands = state.commands.map((c) =>
      pendingIds.has(c.id) ? { ...c, status: 'sent', sentAt: nowIso } : c
    );
  }

  await saveZktecoState(state);
  cache.lastDbSyncMs[key] = nowMs;
  cache.pendingHint[key] = allPendingForDevice.length > pending.length;
  return pending;
}

function normalizePin(pin: string): string {
  return pin.trim().toLowerCase();
}

function stripLeadingZeros(pin: string): string {
  const s = pin.trim().replace(/^0+/, '');
  return s || '0';
}

function resolveDeviceTimezoneOffset(devMeta?: { branch?: string; location?: string; name?: string } | null): string {
  const combined = `${devMeta?.branch || ''} ${devMeta?.location || ''} ${devMeta?.name || ''}`.toLowerCase();
  if (
    /\b(india|mumbai|delhi|bangalore|bengaluru|chennai|hyderabad|kochi|kerala|keralam|ernakulam|erakulam|athani|pune|kolkata|ahmedabad|surat|jaipur)\b/.test(
      combined
    )
  ) {
    return '+05:30';
  }
  return '+04:00';
}

export async function getDeviceAdmsTimeZone(sn: string): Promise<string> {
  if (!sn) return '4';
  const state = await getZktecoState();
  const devMeta = state.devices[sn.trim()];
  const offset = resolveDeviceTimezoneOffset(devMeta);
  return offset === '+05:30' ? '330' : '4';
}

function parseZktecoTimestamp(raw: string, tzOffset = '+04:00'): { date: string; iso: string } | null {
  const trimmed = raw.trim();
  const m = trimmed.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  if (!m) return null;
  const date = m[1];
  const time = m[2];
  // ZKTeco devices report local time; use branch/location timezone offset (+05:30 India, +04:00 UAE)
  const parsed = new Date(`${date}T${time}${tzOffset}`);
  if (Number.isNaN(parsed.getTime())) return null;
  return { date, iso: parsed.toISOString() };
}

function formatZktecoTime12h(rawTime: string): string {
  const m = rawTime.trim().match(/\d{4}-\d{2}-\d{2}[ T](\d{2}):(\d{2})/);
  if (!m) return rawTime;
  const h24 = parseInt(m[1], 10);
  const mins = m[2];
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${mins} ${suffix}`;
}

export async function processZktecoAttLog(sn: string, rawBody: string, ip: string) {
  const lines = rawBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const state = await getZktecoState();
  const users = await db.user.findMany({
    select: {
      id: true,
      staffId: true,
      displayName: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
      status: true,
      dashboardSettings: true,
    },
  });

  const adminAndManagers = users.filter((u) => {
    const r = String(u.role || '').trim().toLowerCase();
    return u.status === 'active' && (r === 'admin' || r === 'administrator' || r === 'manager');
  });

  const devMeta = state.devices[sn || 'UNKNOWN'];
  const tzOffset = resolveDeviceTimezoneOffset(devMeta);
  const deviceLabel = devMeta?.name || devMeta?.branch || (sn || 'Biometric Machine');
  const notificationsToSend: Array<{ userId: string; title: string; body: string; url: string }> = [];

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

    const parsedTime = parseZktecoTimestamp(rawTime, tzOffset);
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

    // Send live in-app + FCM push notifications for recent punches (within 2 hours)
    const punchAgeMs = Math.abs(Date.now() - new Date(parsedTime.iso).getTime());
    if ((action === 'check-in' || action === 'check-out') && punchAgeMs <= 2 * 60 * 60 * 1000) {
      const timeLabel = formatZktecoTime12h(rawTime);
      const isCheckIn = action === 'check-in';

      if (shouldSendNotificationToUser(matchedUser.dashboardSettings, 'attendanceAndOt', matchedUser.role)) {
        notificationsToSend.push({
          userId: matchedUser.id,
          title: isCheckIn ? 'Biometric Check-In Recorded' : 'Biometric Check-Out Recorded',
          body: `${isCheckIn ? 'Checked in' : 'Checked out'} at ${timeLabel} via ${deviceLabel}.`,
          url: '/attendance',
        });
      }

      for (const mgr of adminAndManagers) {
        if (mgr.id === matchedUser.id) continue;
        if (!shouldSendNotificationToUser(mgr.dashboardSettings, 'attendanceAndOt', mgr.role)) continue;
        notificationsToSend.push({
          userId: mgr.id,
          title: isCheckIn ? `Staff Check-In: ${userName}` : `Staff Check-Out: ${userName}`,
          body: `${userName} ${isCheckIn ? 'checked in' : 'checked out'} at ${timeLabel} via ${deviceLabel}.`,
          url: '/attendance',
        });
      }
    }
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

  if (notificationsToSend.length > 0) {
    for (const notif of notificationsToSend) {
      try {
        await db.appNotification.create({
          data: {
            userId: notif.userId,
            title: notif.title,
            body: notif.body,
            url: notif.url,
            read: false,
          },
        });
        await sendFcmPushToUser(notif.userId, notif.title, notif.body, notif.url);
      } catch {
        // ignore individual notification/push errors
      }
    }
    DataService.invalidateCache('appNotifications');
    publishRealtimeEvent('appNotifications', undefined, 'create');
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

export function buildCheckHeartbeatCommand(): string {
  return 'INFO';
}

export function buildRebootCommand(): string {
  return 'REBOOT';
}

export function buildSyncTimeCommand(tzOffset = '+04:00'): string {
  const offsetMinutes = tzOffset === '+05:30' ? 330 : 240;
  const local = new Date(Date.now() + offsetMinutes * 60 * 1000);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth() + 1;
  const day = local.getUTCDate();
  const hour = local.getUTCHours();
  const minute = local.getUTCMinutes();
  const second = local.getUTCSeconds();
  const encoded =
    ((year - 2000) * 12 * 31 + (month - 1) * 31 + (day - 1)) * 86400 +
    hour * 3600 +
    minute * 60 +
    second;
  return `SET OPTION DateTime=${encoded}`;
}

export async function getDeviceTimezoneOffset(sn: string): Promise<string> {
  if (!sn) return '+04:00';
  const state = await getZktecoState();
  return resolveDeviceTimezoneOffset(state.devices[sn.trim()]);
}

export async function queueZktecoCommand(sn: string, command: string, label: string): Promise<ZktecoCommand> {
  const key = sn.trim();
  const state = await getZktecoState();
  const cmdId = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const entry: ZktecoCommand = {
    id: cmdId,
    sn: key,
    command,
    label,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  state.commands.unshift(entry);
  await saveZktecoState(state);
  getLiveCache().pendingHint[key] = true;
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

  if (sn && state.devices[sn]) {
    state.devices[sn] = {
      ...state.devices[sn],
      lastSeenAt: now,
      lastTable: 'CMD_ACK',
    };
    getLiveCache().liveHeartbeat[sn] = {
      ip: state.devices[sn].ip || 'unknown',
      lastSeenAt: now,
      lastTable: 'CMD_ACK',
    };
    changed = true;
  }

  if (changed) {
    await saveZktecoState(state);
    publishRealtimeEvent('zkteco', sn || undefined, 'update');
  }
}

export async function clearZktecoDeviceUsers(sn: string): Promise<void> {
  const key = sn.trim();
  if (!key) return;
  const state = await getZktecoState();
  state.deviceUsers[key] = [];
  await saveZktecoState(state);
}

export async function updateZktecoDeviceUserPrivilege(
  sn: string,
  pin: string,
  privilege: string
): Promise<{ name: string; card: string } | null> {
  const key = sn.trim();
  const safePin = pin.trim();
  if (!key || !safePin) return null;
  const state = await getZktecoState();
  const list = state.deviceUsers[key] || [];
  const idx = list.findIndex((u) => u.pin === safePin);
  if (idx < 0) return null;
  list[idx] = { ...list[idx], privilege };
  state.deviceUsers[key] = list;
  await saveZktecoState(state);
  return { name: list[idx].name || safePin, card: list[idx].card || '' };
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
  publishRealtimeEvent('zkteco', deviceSn, 'update');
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

export async function syncBranchUsersToDevice(sn: string): Promise<
  | { error: string }
  | {
      sn: string;
      branch: string;
      totalBranchStaff: number;
      queuedCount: number;
      alreadyOnDeviceCount: number;
      skippedNoStaffId: number;
    }
> {
  const key = sn.trim();
  if (!key) return { error: 'Device SN is required.' };

  const state = await getZktecoState();
  const dev = state.devices[key];
  if (!dev) return { error: 'Device not found.' };

  const branch = String(dev.branch || '').trim();
  if (!branch) {
    return {
      error: 'No branch is assigned to this ZKTeco device. Click the edit (pencil) icon on the device row to assign a branch first.',
    };
  }

  const normBranch = branch.toLowerCase();
  const activeUsers = await db.$queryRawUnsafe<
    Array<{
      id: string;
      displayName: string | null;
      firstName: string | null;
      lastName: string | null;
      email: string;
      staffId: string | null;
      role: string;
      branch: string | null;
    }>
  >(
    'SELECT `id`, `displayName`, `firstName`, `lastName`, `email`, `staffId`, `role`, `branch` FROM `User` WHERE `status` = ? ORDER BY `displayName` ASC',
    'active'
  );

  const branchUsers = activeUsers.filter(
    (u) => String(u.branch || '').trim().toLowerCase() === normBranch
  );

  const existingPins = new Set(
    (state.deviceUsers[key] || [])
      .map((du) => stripLeadingZeros(normalizePin(du.pin)))
      .filter(Boolean)
  );

  let queuedCount = 0;
  let alreadyOnDeviceCount = 0;
  let skippedNoStaffId = 0;
  const nowIso = new Date().toISOString();

  for (const u of branchUsers) {
    const staffId = String(u.staffId || '').trim();
    if (!staffId) {
      skippedNoStaffId++;
      continue;
    }
    const normStaffPin = stripLeadingZeros(normalizePin(staffId));
    if (existingPins.has(normStaffPin)) {
      alreadyOnDeviceCount++;
      continue;
    }
    const name =
      String(u.displayName || '').trim() ||
      `${u.firstName || ''} ${u.lastName || ''}`.trim() ||
      String(u.email || staffId);
    const privilege = u.role === 'admin' ? '14' : '0';
    const cmdStr = buildPushUserCommand(staffId, name, privilege);
    const cmdId = `${Date.now().toString().slice(-6)}${String(queuedCount).padStart(2, '0')}`;
    state.commands.unshift({
      id: cmdId,
      sn: key,
      command: cmdStr,
      label: `Push New User (${branch}): ${staffId} (${name})`,
      status: 'pending',
      createdAt: nowIso,
    });
    queuedCount++;
  }

  if (queuedCount > 0) {
    await saveZktecoState(state);
    getLiveCache().pendingHint[key] = true;
    publishRealtimeEvent('zkteco', key, 'update');
  }

  return {
    sn: key,
    branch,
    totalBranchStaff: branchUsers.length,
    queuedCount,
    alreadyOnDeviceCount,
    skippedNoStaffId,
  };
}
