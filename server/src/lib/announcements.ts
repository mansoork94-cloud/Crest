import { randomUUID } from 'crypto';
import { db } from '@/lib/db';

export type AnnouncementPriority = 'normal' | 'important' | 'urgent';

export interface AnnouncementRecord {
  id: string;
  title: string;
  message: string;
  priority: AnnouncementPriority;
  targetRoles: string[]; // ['all'] or specific roles like ['project staff', 'sales']
  createdByUid: string;
  createdByName: string;
  createdByRole: string;
  notifiedCount: number;
  createdAt: string;
}

export const ANNOUNCEMENT_ROLE_OPTIONS = [
  { value: 'all', label: 'All Staff' },
  { value: 'project staff', label: 'Project Staff' },
  { value: 'sales', label: 'Sales' },
  { value: 'office-staff', label: 'Office Staff' },
  { value: 'supervisor', label: 'Supervisor' },
  { value: 'storekeeper', label: 'Storekeeper' },
  { value: 'manager', label: 'Manager' },
  { value: 'admin', label: 'Admin' },
  { value: 'client', label: 'Client' },
] as const;

export function canPublishAnnouncements(role?: string | null): boolean {
  const r = String(role || '').trim().toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'manager' || r === 'supervisor';
}

export function normalizeTargetRoles(raw: unknown): string[] {
  let arr: string[] = [];
  if (Array.isArray(raw)) {
    arr = raw.map((v) => String(v || '').trim().toLowerCase()).filter(Boolean);
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        arr = parsed.map((v) => String(v || '').trim().toLowerCase()).filter(Boolean);
      } else {
        arr = [raw.trim().toLowerCase()];
      }
    } catch {
      arr = raw
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);
    }
  }
  const unique = Array.from(new Set(arr));
  if (unique.length === 0 || unique.includes('all')) {
    return ['all'];
  }
  return unique;
}

export function announcementMatchesUserRole(targetRoles: string[], userRole?: string | null): boolean {
  const role = String(userRole || '').trim().toLowerCase();
  const normalizedTargets = normalizeTargetRoles(targetRoles);
  if (normalizedTargets.includes('all')) {
    return role !== 'client';
  }
  if (role === 'administrator' && normalizedTargets.includes('admin')) {
    return true;
  }
  return normalizedTargets.includes(role);
}

let announcementTableEnsured = false;

async function ensureAnnouncementTable(): Promise<void> {
  if (announcementTableEnsured) return;
  try {
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`Announcement\` (
        \`id\` VARCHAR(64) NOT NULL PRIMARY KEY,
        \`title\` VARCHAR(191) NOT NULL,
        \`message\` TEXT NOT NULL,
        \`priority\` VARCHAR(24) NOT NULL DEFAULT 'normal',
        \`targetRoles\` TEXT NOT NULL,
        \`createdByUid\` VARCHAR(191) NOT NULL,
        \`createdByName\` VARCHAR(191) NOT NULL,
        \`createdByRole\` VARCHAR(64) NOT NULL DEFAULT 'admin',
        \`notifiedCount\` INT NOT NULL DEFAULT 0,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        INDEX \`idx_announcement_created_at\` (\`createdAt\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    announcementTableEnsured = true;
  } catch (err: any) {
    console.warn('[Announcement] Table ensure warning:', err?.message || err);
  }
}

function serializeAnnouncement(row: any): AnnouncementRecord {
  const rawPriority = String(row.priority || 'normal').toLowerCase();
  const priority: AnnouncementPriority =
    rawPriority === 'urgent' || rawPriority === 'important' ? rawPriority : 'normal';
  return {
    id: String(row.id || ''),
    title: String(row.title || ''),
    message: String(row.message || ''),
    priority,
    targetRoles: normalizeTargetRoles(row.targetRoles),
    createdByUid: String(row.createdByUid || ''),
    createdByName: String(row.createdByName || 'Admin'),
    createdByRole: String(row.createdByRole || 'admin'),
    notifiedCount: Number(row.notifiedCount || 0),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt || new Date().toISOString()),
  };
}

export async function listAnnouncements(limit = 50): Promise<AnnouncementRecord[]> {
  try {
    await ensureAnnouncementTable();
    const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);
    const rows = (await db.$queryRawUnsafe(
      `SELECT * FROM \`Announcement\` ORDER BY \`createdAt\` DESC LIMIT ${safeLimit}`
    )) as any[];
    return (rows || []).map(serializeAnnouncement);
  } catch (err: any) {
    console.warn('[Announcement] list error:', err?.message || err);
    return [];
  }
}

export async function listAnnouncementsForUser(
  userRole?: string | null,
  limit = 50
): Promise<AnnouncementRecord[]> {
  const all = await listAnnouncements(limit);
  if (canPublishAnnouncements(userRole)) {
    return all;
  }
  return all.filter((a) => announcementMatchesUserRole(a.targetRoles, userRole));
}

export async function createAnnouncementRecord(params: {
  title: string;
  message: string;
  priority?: string;
  targetRoles?: unknown;
  createdByUid: string;
  createdByName: string;
  createdByRole: string;
  notifiedCount: number;
}): Promise<AnnouncementRecord> {
  await ensureAnnouncementTable();
  const id = randomUUID();
  const title = String(params.title || '').trim().slice(0, 190);
  const message = String(params.message || '').trim().slice(0, 4000);
  const rawP = String(params.priority || 'normal').trim().toLowerCase();
  const priority: AnnouncementPriority =
    rawP === 'urgent' || rawP === 'important' ? rawP : 'normal';
  const targetRoles = normalizeTargetRoles(params.targetRoles);
  const now = new Date();

  await db.$executeRawUnsafe(
    `INSERT INTO \`Announcement\` (
      \`id\`, \`title\`, \`message\`, \`priority\`, \`targetRoles\`,
      \`createdByUid\`, \`createdByName\`, \`createdByRole\`, \`notifiedCount\`, \`createdAt\`
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    title,
    message,
    priority,
    JSON.stringify(targetRoles),
    params.createdByUid,
    params.createdByName,
    params.createdByRole,
    Number(params.notifiedCount || 0),
    now
  );

  return {
    id,
    title,
    message,
    priority,
    targetRoles,
    createdByUid: params.createdByUid,
    createdByName: params.createdByName,
    createdByRole: params.createdByRole,
    notifiedCount: Number(params.notifiedCount || 0),
    createdAt: now.toISOString(),
  };
}

export async function deleteAnnouncementRecord(id: string): Promise<void> {
  await ensureAnnouncementTable();
  await db.$executeRawUnsafe(`DELETE FROM \`Announcement\` WHERE \`id\` = ?`, id);
}
