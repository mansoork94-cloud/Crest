import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

function findProjectRoot(startDir: string): string {
  let curr = path.resolve(startDir);
  while (curr) {
    // Skip build output folders (.next, or build/standalone since distDir is 'build')
    // so the database is found in the real project root, not inside the build.
    const parts = curr.split(path.sep);
    const isInsideNext =
      parts.includes('.next') ||
      parts.includes('standalone') ||
      fs.existsSync(path.join(curr, 'BUILD_ID'));
    if (!isInsideNext) {
      if (fs.existsSync(path.join(curr, 'prisma', 'schema.prisma')) || fs.existsSync(path.join(curr, 'package.json'))) {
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
  const dbUrl = envUrl || 'file:./dev.db';

  if (dbUrl.startsWith('file:')) {
    const filePath = dbUrl.replace(/^file:/, '');
    if (!path.isAbsolute(filePath)) {
      const cwd = process.cwd();
      const projectRoot = findProjectRoot(cwd);
      const targetDbPath = path.resolve(projectRoot, 'prisma', 'dev.db');
      return `file:${targetDbPath.replace(/\\/g, '/')}`;
    }
  }
  return dbUrl;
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

// Which SQL dialect raw queries must use (see scripts/prisma-db.cjs).
export const isMySql = /^mysql:\/\//i.test(dbUrl || '');

/** Quote a table/column name for raw SQL in the active dialect. */
export function quoteIdent(name: string): string {
  return isMySql ? `\`${name.replace(/`/g, '')}\`` : `"${name.replace(/"/g, '')}"`;
}

if (!isMySql && !globalForPrisma.prismaWalInitialized) {
  globalForPrisma.prismaWalInitialized = true;
  db.$queryRawUnsafe('PRAGMA journal_mode = WAL;')
    .then(() => db.$queryRawUnsafe('PRAGMA synchronous = NORMAL;'))
    .then(() => db.$queryRawUnsafe('PRAGMA busy_timeout = 5000;'))
    .catch(() => {});
}

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;
