import { randomUUID } from 'crypto';
import { db } from '@/lib/db';

export type AssetKind = 'tool' | 'vehicle';
export type AssetVerificationStatus = 'Verified' | 'Damaged' | 'Missing';

export interface AssetVerificationRecord {
  id: string;
  month: string; // YYYY-MM
  userId: string;
  userName: string;
  assetType: AssetKind;
  assetId: string;
  assetName: string;
  verificationStatus: AssetVerificationStatus;
  condition: string;
  note: string;
  verifiedAt: string;
}

export interface MonthlyVerificationWindow {
  month: string; // YYYY-MM
  today: string; // YYYY-MM-DD
  day: number;
  daysInMonth: number;
  windowStartDay: number; // last 2 days: daysInMonth - 1
  windowStartDate: string; // YYYY-MM-DD
  deadlineDate: string; // YYYY-MM-DD
  isVerificationWindow: boolean;
  daysUntilWindow: number;
}

export function getMonthlyVerificationWindow(now = new Date(), overrideMonth?: string | null): MonthlyVerificationWindow {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const today = fmt.format(now).slice(0, 10);
  const [nowY, nowM, nowD] = today.split('-').map(Number);

  let y = nowY;
  let m = nowM;
  const cleanOverride = String(overrideMonth || '').trim();
  if (/^\d{4}-\d{2}$/.test(cleanOverride)) {
    const [oy, om] = cleanOverride.split('-').map(Number);
    if (oy >= 2020 && om >= 1 && om <= 12) {
      y = oy;
      m = om;
    }
  }

  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const windowStartDay = Math.max(1, daysInMonth - 2); // Starts 2 days before month end (e.g., 29th in a 31-day month)
  const monthStr = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
  const windowStartDate = `${monthStr}-${String(windowStartDay).padStart(2, '0')}`;
  const deadlineDate = `${monthStr}-${String(daysInMonth).padStart(2, '0')}`;

  const isCurrentMonth = y === nowY && m === nowM;
  const isVerificationWindow = isCurrentMonth ? nowD >= windowStartDay : false;
  const daysUntilWindow = isCurrentMonth ? Math.max(0, windowStartDay - nowD) : 0;

  return {
    month: monthStr,
    today,
    day: nowD,
    daysInMonth,
    windowStartDay,
    windowStartDate,
    deadlineDate,
    isVerificationWindow,
    daysUntilWindow,
  };
}

let tableEnsured = false;

async function ensureAssetVerificationTable(): Promise<void> {
  if (tableEnsured) return;
  try {
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`AssetVerification\` (
        \`id\` VARCHAR(64) NOT NULL PRIMARY KEY,
        \`month\` VARCHAR(7) NOT NULL,
        \`userId\` VARCHAR(191) NOT NULL,
        \`userName\` VARCHAR(191) NOT NULL,
        \`assetType\` VARCHAR(32) NOT NULL DEFAULT 'tool',
        \`assetId\` VARCHAR(64) NOT NULL,
        \`assetName\` VARCHAR(191) NOT NULL,
        \`verificationStatus\` VARCHAR(32) NOT NULL DEFAULT 'Verified',
        \`condition\` VARCHAR(32) NOT NULL DEFAULT 'Good',
        \`note\` TEXT NULL,
        \`verifiedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE INDEX \`uniq_asset_verif_month_asset\` (\`month\`, \`assetType\`, \`assetId\`),
        INDEX \`idx_asset_verif_month_user\` (\`month\`, \`userId\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    tableEnsured = true;
  } catch (err: any) {
    console.warn('[AssetVerification] Table ensure warning:', err?.message || err);
  }
}

function serializeRecord(row: any): AssetVerificationRecord {
  const st = String(row.verificationStatus || 'Verified');
  const verificationStatus: AssetVerificationStatus =
    st === 'Damaged' || st === 'Missing' ? st : 'Verified';
  return {
    id: String(row.id || ''),
    month: String(row.month || ''),
    userId: String(row.userId || ''),
    userName: String(row.userName || ''),
    assetType: row.assetType === 'vehicle' ? 'vehicle' : 'tool',
    assetId: String(row.assetId || ''),
    assetName: String(row.assetName || ''),
    verificationStatus,
    condition: String(row.condition || 'Good'),
    note: String(row.note || ''),
    verifiedAt:
      row.verifiedAt instanceof Date
        ? row.verifiedAt.toISOString()
        : String(row.verifiedAt || new Date().toISOString()),
  };
}

export async function listAssetVerificationsForMonth(month: string): Promise<AssetVerificationRecord[]> {
  try {
    await ensureAssetVerificationTable();
    const rows = (await db.$queryRawUnsafe(
      `SELECT * FROM \`AssetVerification\` WHERE \`month\` = ? ORDER BY \`verifiedAt\` DESC`,
      month
    )) as any[];
    return (rows || []).map(serializeRecord);
  } catch (err: any) {
    console.warn('[AssetVerification] list error:', err?.message || err);
    return [];
  }
}

export async function upsertAssetVerification(params: {
  month: string;
  userId: string;
  userName: string;
  assetType: AssetKind;
  assetId: string;
  assetName: string;
  verificationStatus: AssetVerificationStatus;
  condition: string;
  note?: string;
}): Promise<AssetVerificationRecord> {
  await ensureAssetVerificationTable();
  const id = randomUUID();
  const now = new Date();
  const cleanNote = String(params.note || '').trim().slice(0, 1000);
  const cleanCondition = String(params.condition || 'Good').trim().slice(0, 32) || 'Good';

  await db.$executeRawUnsafe(
    `INSERT INTO \`AssetVerification\` (
      \`id\`, \`month\`, \`userId\`, \`userName\`, \`assetType\`, \`assetId\`, \`assetName\`,
      \`verificationStatus\`, \`condition\`, \`note\`, \`verifiedAt\`
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      \`userId\` = VALUES(\`userId\`),
      \`userName\` = VALUES(\`userName\`),
      \`assetName\` = VALUES(\`assetName\`),
      \`verificationStatus\` = VALUES(\`verificationStatus\`),
      \`condition\` = VALUES(\`condition\`),
      \`note\` = VALUES(\`note\`),
      \`verifiedAt\` = VALUES(\`verifiedAt\`)`,
    id,
    params.month,
    params.userId,
    params.userName,
    params.assetType,
    params.assetId,
    params.assetName.slice(0, 190),
    params.verificationStatus,
    cleanCondition,
    cleanNote,
    now
  );

  return {
    id,
    month: params.month,
    userId: params.userId,
    userName: params.userName,
    assetType: params.assetType,
    assetId: params.assetId,
    assetName: params.assetName,
    verificationStatus: params.verificationStatus,
    condition: cleanCondition,
    note: cleanNote,
    verifiedAt: now.toISOString(),
  };
}
