#!/usr/bin/env node
// Prepares Prisma for the database chosen by DATABASE_URL, before `next build`.
//
//   DATABASE_URL unset or file:...  -> SQLite (prisma/schema.prisma), as on-prem installs use
//   DATABASE_URL=mysql://...        -> MySQL/MariaDB: generates prisma/schema.mysql.prisma from
//                                      schema.prisma, generates the client for it and creates /
//                                      updates the tables (prisma db push, never drops data).
//
// Set PRISMA_DB_PUSH=false to skip creating/updating tables during the build.
//
// `node scripts/prisma-db.cjs --runtime` (run by `npm start`) only creates/updates the
// MySQL tables and the initial admin, without regenerating the client. Both the build
// and the runtime step only warn if the database is unreachable, so a database problem
// never blocks the deploy; the app's runtime logs then show the database error.

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const baseSchema = path.join(root, 'prisma', 'schema.prisma');
const mysqlSchema = path.join(root, 'prisma', 'schema.mysql.prisma');
const url = process.env.DATABASE_URL || '';
const isMySql = /^mysql:\/\//i.test(url);

const runtimeOnly = process.argv.includes('--runtime');

function run(cmd) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: root });
}

// Print where we connect (never the password) and catch common URL mistakes.
function describeMySqlUrl(raw) {
  const authority = raw.replace(/^mysql:\/\//i, '').split('/')[0];
  if ((authority.match(/@/g) || []).length > 1) {
    console.warn('WARNING: DATABASE_URL has more than one "@". Write any "@" in the password as %40.');
  }
  try {
    const u = new URL(raw);
    console.log(`MySQL target: user=${decodeURIComponent(u.username)} host=${u.hostname} port=${u.port || 3306} db=${u.pathname.slice(1)}`);
  } catch {
    console.warn('WARNING: DATABASE_URL is not a valid URL.');
  }
}

// Create/update tables and the initial admin. Never throws: a database that is
// unreachable from this machine must not block the build or the server start.
function syncMySql() {
  if (process.env.PRISMA_DB_PUSH === 'false') return;
  try {
    run('npx prisma db push --schema=prisma/schema.mysql.prisma --skip-generate');
    run('node scripts/create-initial-admin.cjs');
  } catch {
    console.warn(
      'WARNING: could not set up the MySQL tables (see the Prisma error above). ' +
        'P1000 = wrong user/password, or this server is not allowed to connect to the database. ' +
        'Continuing; the app will retry when it starts.'
    );
  }
}

// SQLite TEXT is unbounded; MySQL String defaults to VARCHAR(191). Make every plain
// String a LONGTEXT so long JSON / base64 values fit, but keep ids, unique fields and
// foreign keys as VARCHAR so they can be indexed.
function toMySqlSchema(src) {
  const out = [];
  let inModel = false;
  let keyFields = new Set();
  const lines = src.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    if (/^\s*datasource\s+\w+\s*\{/.test(line)) {
      out.push(line);
      while (!/^\s*\}/.test(lines[++i])) {
        const l = lines[i];
        if (/^\s*provider\s*=/.test(l)) out.push('  provider = "mysql"');
        else if (/^\s*url\s*=/.test(l)) out.push('  url      = env("DATABASE_URL")');
        else out.push(l);
      }
      out.push(lines[i]);
      continue;
    }

    const modelStart = line.match(/^\s*model\s+\w+\s*\{/);
    if (modelStart) {
      inModel = true;
      keyFields = new Set();
      // Collect foreign-key and composite-index fields of this model first.
      for (let j = i + 1; j < lines.length && !/^\s*\}/.test(lines[j]); j++) {
        for (const m of lines[j].matchAll(/(?:fields:\s*|@@(?:index|unique|id)\(\s*)\[([^\]]*)\]/g)) {
          m[1].split(',').map((s) => s.trim()).filter(Boolean).forEach((f) => keyFields.add(f));
        }
      }
      out.push(line);
      continue;
    }
    if (inModel && /^\s*\}/.test(line)) {
      inModel = false;
      out.push(line);
      continue;
    }

    if (inModel) {
      const m = line.match(/^(\s+)(\w+)(\s+)(String\??)(?![\w\[])(.*)$/);
      if (m) {
        const [, indent, name, gap, type, rest] = m;
        const isKey = /@id\b|@unique\b|@db\./.test(rest) || keyFields.has(name);
        if (!isKey) {
          const commentAt = rest.indexOf('//');
          const attrs = commentAt >= 0 ? rest.slice(0, commentAt).trimEnd() : rest.trimEnd();
          const comment = commentAt >= 0 ? ' ' + rest.slice(commentAt) : '';
          line = `${indent}${name}${gap}${type}${attrs ? attrs : ''} @db.LongText${comment}`;
        }
      }
    }
    out.push(line);
  }
  return out.join('\n');
}

if (runtimeOnly) {
  if (isMySql && fs.existsSync(mysqlSchema)) {
    describeMySqlUrl(url);
    syncMySql();
  }
} else if (isMySql) {
  const schema = toMySqlSchema(fs.readFileSync(baseSchema, 'utf8'));
  fs.writeFileSync(
    mysqlSchema,
    '// GENERATED by scripts/prisma-db.cjs from schema.prisma. Do not edit; edit schema.prisma.\n' + schema
  );
  console.log('Database: MySQL (prisma/schema.mysql.prisma)');
  describeMySqlUrl(url);
  run('npx prisma generate --schema=prisma/schema.mysql.prisma');
  syncMySql();
} else {
  console.log('Database: SQLite (prisma/schema.prisma)');
  run('npx prisma generate');
}

module.exports = { toMySqlSchema };
