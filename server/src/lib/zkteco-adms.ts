import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';

export interface ZktecoDeviceInfo {
  sn: string;
  ip: string;
  lastSeenAt: string;
  totalPunches: number;
  lastTable?: string;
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

export interface ZktecoStateDoc {
  id: string;
  devices: Record<string, ZktecoDeviceInfo>;
  logs: ZktecoPunchLog[];
}

const STATE_DOC_ID = 'zkteco-adms-state';

export async function getZktecoState(): Promise<ZktecoStateDoc> {
  const doc = await DataService.getDoc('systemSettings', STATE_DOC_ID).catch(() => null);
  return {
    id: STATE_DOC_ID,
    devices: (doc?.devices && typeof doc.devices === 'object' ? doc.devices : {}) as Record<string, ZktecoDeviceInfo>,
    logs: Array.isArray(doc?.logs) ? doc.logs : [],
  };
}

async function saveZktecoState(state: ZktecoStateDoc) {
  await DataService.ensureCollectionTableExists('systemSettings');
  await DataService.createDoc('systemSettings', {
    id: STATE_DOC_ID,
    devices: state.devices,
    logs: state.logs.slice(0, 60),
  });
}

export async function recordZktecoHeartbeat(sn: string, ip: string, lastTable?: string) {
  if (!sn) return;
  const state = await getZktecoState();
  const prev = state.devices[sn];
  state.devices[sn] = {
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
    sn: sn || 'UNKNOWN',
    ip: ip || prevDev?.ip || 'unknown',
    lastSeenAt: new Date().toISOString(),
    totalPunches: (prevDev?.totalPunches || 0) + processedCount,
    lastTable: 'ATTLOG',
  };

  await saveZktecoState(state);
  if (processedCount > 0) {
    DataService.invalidateCache('timeAttendance');
  }

  return processedCount;
}
