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

function getDatabaseUrl(): string | undefined {
  const envUrl = process.env.DATABASE_URL;
  if (!envUrl) return undefined;

  if (envUrl.startsWith('file:')) {
    const filePath = envUrl.replace(/^file:/, '');
    if (!path.isAbsolute(filePath)) {
      const cwd = process.cwd();
      const projectRoot = findProjectRoot(cwd);
      const targetDbPath = path.resolve(projectRoot, 'prisma', 'dev.db');
      return `file:${targetDbPath.replace(/\\/g, '/')}`;
    }
  }
  if (envUrl.startsWith('mysql://') || envUrl.startsWith('mysqls://')) {
    try {
      const parsed = new URL(envUrl);
      if (!parsed.searchParams.has('connection_limit')) {
        parsed.searchParams.set('connection_limit', '2');
      }
      if (!parsed.searchParams.has('pool_timeout')) {
        parsed.searchParams.set('pool_timeout', '15');
      }
      return parsed.toString();
    } catch {
      return envUrl;
    }
  }
  return envUrl;
}

const dbUrl = getDatabaseUrl();

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaWalInitialized: boolean | undefined;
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

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;
