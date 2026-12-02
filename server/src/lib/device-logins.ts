import { randomUUID } from 'crypto';
import { db } from '@/lib/db';

export interface DeviceLoginRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  platform: string; // 'Android' | 'iOS' | 'Web'
  deviceModel: string;
  osVersion: string;
  appVersion: string;
  ipAddress: string;
  userAgent: string;
  loginAt: string;
}

let tableEnsured = false;

async function ensureTableExists(): Promise<void> {
  if (tableEnsured) return;
  try {
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`UserDeviceLogin\` (
        \`id\` VARCHAR(64) NOT NULL PRIMARY KEY,
        \`userId\` VARCHAR(191) NOT NULL,
        \`userEmail\` VARCHAR(191) NOT NULL,
        \`userName\` VARCHAR(191) NOT NULL,
        \`platform\` VARCHAR(32) NOT NULL,
        \`deviceModel\` VARCHAR(191) NOT NULL,
        \`osVersion\` VARCHAR(128) NOT NULL,
        \`appVersion\` VARCHAR(64) NOT NULL,
        \`ipAddress\` VARCHAR(128) NOT NULL,
        \`userAgent\` TEXT NULL,
        \`loginAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        INDEX \`idx_udl_user_login\` (\`userId\`, \`loginAt\` DESC),
        INDEX \`idx_udl_login\` (\`loginAt\` DESC)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    tableEnsured = true;
  } catch (err: any) {
    console.warn('[DeviceLogins] Table ensure warning:', err?.message || err);
  }
}

function parseWebUserAgent(uaRaw: string): { platform: string; deviceModel: string; osVersion: string } {
  const ua = uaRaw || '';
  const lower = ua.toLowerCase();

  let browser = 'Browser';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Chrome';
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari';
  else if (lower.includes('firefox/')) browser = 'Firefox';

  let os = 'Unknown OS';
  if (lower.includes('windows nt 10.0')) os = 'Windows 10/11';
  else if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('iphone')) os = 'iPhone (Web)';
  else if (lower.includes('ipad')) os = 'iPad (Web)';
  else if (lower.includes('mac os x')) os = 'macOS';
  else if (lower.includes('android')) os = 'Android (Web)';
  else if (lower.includes('linux')) os = 'Linux';

  return {
    platform: 'Web',
    deviceModel: `${browser} on ${os}`,
    osVersion: os,
  };
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'Unknown';
}

function normalizeIso(val: any): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  const s = String(val).trim();
  // MySQL DATETIME strings without timezone ("YYYY-MM-DD HH:mm:ss[.SSS]") are stored in UTC
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(s)) {
    return `${s.replace(' ', 'T')}Z`;
  }
  return s;
}

function serializeRow(row: any): DeviceLoginRecord & { loggedInAt: string } {
  const iso = normalizeIso(row.loginAt);
  return {
    id: String(row.id || ''),
    userId: String(row.userId || ''),
    userEmail: String(row.userEmail || ''),
    userName: String(row.userName || ''),
    platform: String(row.platform || 'Web'),
    deviceModel: String(row.deviceModel || 'Unknown Device'),
    osVersion: String(row.osVersion || ''),
    appVersion: String(row.appVersion || ''),
    ipAddress: String(row.ipAddress || ''),
    userAgent: String(row.userAgent || ''),
    loginAt: iso,
    loggedInAt: iso,
  };
}

export async function recordUserDeviceLogin(params: {
  userId: string;
  userEmail: string;
  userName: string;
  deviceInfo?: {
    platform?: string;
    deviceModel?: string;
    osVersion?: string;
    appVersion?: string;
  } | null;
  ipAddress: string;
  userAgent: string;
}): Promise<void> {
  try {
    await ensureTableExists();
    const parsedUa = parseWebUserAgent(params.userAgent);
    const di = params.deviceInfo || {};
    const platform = String(di.platform || parsedUa.platform).trim().slice(0, 32) || 'Web';
    const deviceModel = String(di.deviceModel || parsedUa.deviceModel).trim().slice(0, 190) || 'Unknown Device';
    const osVersion = String(di.osVersion || parsedUa.osVersion).trim().slice(0, 120);
    const appVersion = String(di.appVersion || (platform === 'Web' ? 'Web Portal' : '')).trim().slice(0, 60);
    const ipAddress = String(params.ipAddress || 'Unknown').trim().slice(0, 120);
    const userAgent = String(params.userAgent || '').slice(0, 500);

    const id = randomUUID();
    const now = new Date();

    await db.$executeRawUnsafe(
      `INSERT INTO \`UserDeviceLogin\` (
        \`id\`, \`userId\`, \`userEmail\`, \`userName\`,
        \`platform\`, \`deviceModel\`, \`osVersion\`, \`appVersion\`,
        \`ipAddress\`, \`userAgent\`, \`loginAt\`
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      params.userId,
      params.userEmail,
      params.userName,
      platform,
      deviceModel,
      osVersion,
      appVersion,
      ipAddress,
      userAgent,
      now
    );

    // Keep User.lastLoginAt in sync with the latest login timestamp
    await db.user
      .update({
        where: { id: params.userId },
        data: { lastLoginAt: now.toISOString() },
      })
      .catch(() => {});
  } catch (err: any) {
    console.warn('[DeviceLogins] Record login error:', err?.message || err);
  }
}

export async function getLatestDeviceByUser(): Promise<Record<string, DeviceLoginRecord>> {
  try {
    await ensureTableExists();
    const rows = (await db.$queryRawUnsafe(`
      SELECT l.*
      FROM \`UserDeviceLogin\` l
      INNER JOIN (
        SELECT \`userId\`, MAX(\`loginAt\`) AS maxLogin
        FROM \`UserDeviceLogin\`
        GROUP BY \`userId\`
      ) latest ON l.\`userId\` = latest.\`userId\` AND l.\`loginAt\` = latest.maxLogin
    `)) as any[];

    const map: Record<string, DeviceLoginRecord> = {};
    for (const row of rows || []) {
      const rec = serializeRow(row);
      if (rec.userId && !map[rec.userId]) {
        map[rec.userId] = rec;
      }
    }
    return map;
  } catch (err: any) {
    console.warn('[DeviceLogins] getLatestDeviceByUser error:', err?.message || err);
    return {};
  }
}

export async function getDeviceLoginHistory(userId?: string, limit = 60): Promise<DeviceLoginRecord[]> {
  try {
    await ensureTableExists();
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const rows = userId
      ? ((await db.$queryRawUnsafe(
          `SELECT * FROM \`UserDeviceLogin\` WHERE \`userId\` = ? ORDER BY \`loginAt\` DESC LIMIT ${safeLimit}`,
          userId
        )) as any[])
      : ((await db.$queryRawUnsafe(
          `SELECT * FROM \`UserDeviceLogin\` ORDER BY \`loginAt\` DESC LIMIT ${safeLimit}`
        )) as any[]);

    return (rows || []).map(serializeRow);
  } catch (err: any) {
    console.warn('[DeviceLogins] getDeviceLoginHistory error:', err?.message || err);
    return [];
  }
}
