import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

function findProjectRoot(startDir: string): string {
  let curr = path.resolve(startDir);
  while (curr) {
    const isInsideNext = curr.split(path.sep).includes('.next');
    if (!isInsideNext) {
      if (
        fs.existsSync(path.join(curr, 'prisma', 'schema.prisma')) ||
        fs.existsSync(path.join(curr, 'package.json'))
      ) {
        return curr;
      }
    }
    const parent = path.dirname(curr);
    if (parent === curr) break;
    curr = parent;
  }
  return startDir;
}

function stripSurroundingQuotes(raw: string): string {
  let s = raw.trim();
  while (
    s.length >= 2 &&
    ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"')))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function parseClampedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(stripSurroundingQuotes(raw), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function getDatabaseUrl(): string | undefined {
  const rawEnvUrl = process.env.DATABASE_URL;
  if (!rawEnvUrl) return undefined;
  const envUrl = stripSurroundingQuotes(rawEnvUrl);
  if (!envUrl) return undefined;

  if (envUrl.startsWith('file:')) {
    const filePath = envUrl.replace(/^file:/, '');
    if (!path.isAbsolute(filePath)) {
      const cwd = process.cwd();
      const projectRoot = findProjectRoot(cwd);
      const targetDbPath = path.resolve(projectRoot, 'prisma', 'dev.db');
      return `file:${targetDbPath.replace(/\\/g, '/')}`;
    }
    return envUrl;
  }
  if (envUrl.startsWith('mysql://') || envUrl.startsWith('mysqls://')) {
    try {
      const parsed = new URL(envUrl);
      const connectionLimit = parseClampedInt(process.env.DB_CONNECTION_LIMIT, 5, 1, 30);
      const poolTimeout = parseClampedInt(process.env.DB_POOL_TIMEOUT, 30, 5, 120);
      const connectTimeout = parseClampedInt(process.env.DB_CONNECT_TIMEOUT, 10, 3, 60);

      if (!parsed.searchParams.has('connection_limit')) {
        parsed.searchParams.set('connection_limit', String(connectionLimit));
      }
      if (!parsed.searchParams.has('pool_timeout')) {
        parsed.searchParams.set('pool_timeout', String(poolTimeout));
      }
      if (!parsed.searchParams.has('connect_timeout')) {
        parsed.searchParams.set('connect_timeout', String(connectTimeout));
      }
      return parsed.toString();
    } catch {
      return envUrl;
    }
  }
  return envUrl;
}

const dbUrl = getDatabaseUrl();
const isMysqlUrl = Boolean(dbUrl && (dbUrl.startsWith('mysql://') || dbUrl.startsWith('mysqls://')));

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaWalInitialized: boolean | undefined;
  prismaShutdownRegistered: boolean | undefined;
  prismaKeepaliveTimer: ReturnType<typeof setTimeout> | undefined;
  prismaKeepaliveStarted: boolean | undefined;
};

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    ...(dbUrl ? { datasources: { db: { url: dbUrl } } } : {}),
  });

if (!globalForPrisma.prismaWalInitialized && dbUrl?.startsWith('file:')) {
  globalForPrisma.prismaWalInitialized = true;
  db.$queryRawUnsafe('PRAGMA journal_mode = WAL;')
    .then(() => db.$queryRawUnsafe('PRAGMA synchronous = NORMAL;'))
    .then(() => db.$queryRawUnsafe('PRAGMA busy_timeout = 5000;'))
    .catch(() => {});
}

if (!globalForPrisma.prismaShutdownRegistered && typeof process !== 'undefined' && typeof process.once === 'function') {
  globalForPrisma.prismaShutdownRegistered = true;
  const gracefulDisconnect = () => {
    if (globalForPrisma.prismaKeepaliveTimer) {
      clearTimeout(globalForPrisma.prismaKeepaliveTimer);
      globalForPrisma.prismaKeepaliveTimer = undefined;
    }
    db.$disconnect().catch(() => {});
  };
  process.once('beforeExit', gracefulDisconnect);
  process.once('SIGTERM', gracefulDisconnect);
  process.once('SIGINT', gracefulDisconnect);
}

/**
 * Keeps a single warm MySQL connection alive under Hostinger's 20s wait_timeout
 * to avoid unnecessary reconnect churn, while automatically backing off on errors
 * (especially error 1226 max_connections_per_hour) so it never hammers the server.
 */
export function startDbKeepalive(): void {
  if (!isMysqlUrl) return;
  if (globalForPrisma.prismaKeepaliveStarted) return;

  const rawInterval = process.env.DB_KEEPALIVE_INTERVAL_MS;
  if (rawInterval !== undefined && stripSurroundingQuotes(rawInterval) === '0') {
    return;
  }

  globalForPrisma.prismaKeepaliveStarted = true;
  const baseIntervalMs = parseClampedInt(rawInterval, 14_000, 5_000, 60_000);
  let consecutiveFailures = 0;

  const scheduleNext = (delayMs: number) => {
    const timer = setTimeout(runPing, delayMs);
    if (typeof (timer as any).unref === 'function') {
      (timer as any).unref();
    }
    globalForPrisma.prismaKeepaliveTimer = timer;
  };

  const runPing = async () => {
    try {
      await db.$queryRawUnsafe('SELECT 1');
      consecutiveFailures = 0;
      scheduleNext(baseIntervalMs);
    } catch (err: any) {
      consecutiveFailures += 1;
      const msg = String(err?.message || '');
      const isQuotaError = msg.includes('1226') || msg.toLowerCase().includes('max_connections_per_hour');
      const backoffMs = isQuotaError
        ? 5 * 60_000
        : Math.min(5 * 60_000, 60_000 * Math.pow(2, Math.min(consecutiveFailures - 1, 3)));
      if (consecutiveFailures === 1) {
        console.warn(`[db] Keepalive ping paused for ${Math.round(backoffMs / 1000)}s due to connection error.`);
      }
      scheduleNext(backoffMs);
    }
  };

  scheduleNext(baseIntervalMs);
}

globalForPrisma.prisma = db;
