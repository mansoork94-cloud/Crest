import { randomUUID } from 'crypto';
import { db } from '@/lib/db';

export interface PublicHolidayRecord {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  type: 'Public Holiday' | 'Normal Holiday';
  note: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
}

let holidayTableEnsured = false;

async function ensureHolidayTable(): Promise<void> {
  if (holidayTableEnsured) return;
  try {
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`PublicHoliday\` (
        \`id\` VARCHAR(64) NOT NULL PRIMARY KEY,
        \`date\` VARCHAR(16) NOT NULL,
        \`name\` VARCHAR(191) NOT NULL,
        \`type\` VARCHAR(32) NOT NULL DEFAULT 'Public Holiday',
        \`note\` VARCHAR(255) NULL,
        \`createdByUid\` VARCHAR(191) NULL,
        \`createdByName\` VARCHAR(191) NULL,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE INDEX \`uniq_public_holiday_date\` (\`date\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    holidayTableEnsured = true;
  } catch (err: any) {
    console.warn('[PublicHoliday] Table ensure warning:', err?.message || err);
  }
}

function serializeHoliday(row: any): PublicHolidayRecord {
  return {
    id: String(row.id || ''),
    date: String(row.date || ''),
    name: String(row.name || 'Holiday'),
    type: row.type === 'Normal Holiday' ? 'Normal Holiday' : 'Public Holiday',
    note: String(row.note || ''),
    createdByUid: String(row.createdByUid || ''),
    createdByName: String(row.createdByName || ''),
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt || ''),
  };
}

export async function listPublicHolidays(): Promise<PublicHolidayRecord[]> {
  try {
    await ensureHolidayTable();
    const rows = (await db.$queryRawUnsafe(
      `SELECT * FROM \`PublicHoliday\` ORDER BY \`date\` DESC`
    )) as any[];
    return (rows || []).map(serializeHoliday);
  } catch (err: any) {
    console.warn('[PublicHoliday] list error:', err?.message || err);
    return [];
  }
}

export async function upsertPublicHoliday(params: {
  date: string;
  name: string;
  type?: string;
  note?: string;
  createdByUid?: string;
  createdByName?: string;
}): Promise<PublicHolidayRecord> {
  await ensureHolidayTable();
  const cleanDate = String(params.date || '').trim().slice(0, 10);
  const cleanName = String(params.name || 'Public Holiday').trim().slice(0, 190);
  const cleanType = params.type === 'Normal Holiday' ? 'Normal Holiday' : 'Public Holiday';
  const cleanNote = String(params.note || '').trim().slice(0, 250);
  const id = randomUUID();
  const now = new Date();

  await db.$executeRawUnsafe(
    `INSERT INTO \`PublicHoliday\` (
      \`id\`, \`date\`, \`name\`, \`type\`, \`note\`, \`createdByUid\`, \`createdByName\`, \`createdAt\`
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      \`name\` = VALUES(\`name\`),
      \`type\` = VALUES(\`type\`),
      \`note\` = VALUES(\`note\`),
      \`createdByUid\` = VALUES(\`createdByUid\`),
      \`createdByName\` = VALUES(\`createdByName\`)`,
    id,
    cleanDate,
    cleanName,
    cleanType,
    cleanNote,
    params.createdByUid || '',
    params.createdByName || '',
    now
  );

  const rows = (await db.$queryRawUnsafe(
    `SELECT * FROM \`PublicHoliday\` WHERE \`date\` = ? LIMIT 1`,
    cleanDate
  )) as any[];
  return serializeHoliday(rows?.[0] || {
    id,
    date: cleanDate,
    name: cleanName,
    type: cleanType,
    note: cleanNote,
    createdByUid: params.createdByUid || '',
    createdByName: params.createdByName || '',
    createdAt: now,
  });
}

export async function updatePublicHoliday(
  id: string,
  params: {
    date: string;
    name: string;
    type?: string;
    note?: string;
  }
): Promise<PublicHolidayRecord> {
  await ensureHolidayTable();
  const cleanDate = String(params.date || '').trim().slice(0, 10);
  const cleanName = String(params.name || 'Public Holiday').trim().slice(0, 190);
  const cleanType = params.type === 'Normal Holiday' ? 'Normal Holiday' : 'Public Holiday';
  const cleanNote = String(params.note || '').trim().slice(0, 250);

  await db.$executeRawUnsafe(
    `UPDATE \`PublicHoliday\`
     SET \`date\` = ?, \`name\` = ?, \`type\` = ?, \`note\` = ?
     WHERE \`id\` = ?`,
    cleanDate,
    cleanName,
    cleanType,
    cleanNote,
    id
  );

  const rows = (await db.$queryRawUnsafe(
    `SELECT * FROM \`PublicHoliday\` WHERE \`id\` = ? LIMIT 1`,
    id
  )) as any[];
  return serializeHoliday(rows?.[0] || {
    id,
    date: cleanDate,
    name: cleanName,
    type: cleanType,
    note: cleanNote,
  });
}

export async function deletePublicHoliday(id: string): Promise<void> {
  await ensureHolidayTable();
  await db.$executeRawUnsafe(`DELETE FROM \`PublicHoliday\` WHERE \`id\` = ?`, id);
}
