import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';

async function requireAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.uid) return null;
  let user = await db.user.findUnique({ where: { id: payload.uid } });
  if (!user && payload.email) {
    user = await db.user.findUnique({ where: { email: payload.email } });
  }
  if (!user || user.role !== 'admin' || user.status === 'inactive' || user.status === 'disabled') {
    return null;
  }
  return user;
}

function escapeSqlValue(val: any): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : 'NULL';
  }
  if (typeof val === 'bigint') return val.toString();
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (val instanceof Date) {
    return `'${val.toISOString().slice(0, 19).replace('T', ' ')}'`;
  }
  if (Buffer.isBuffer(val)) {
    return `X'${val.toString('hex')}'`;
  }
  if (typeof val === 'object') {
    val = JSON.stringify(val);
  }
  const str = String(val)
    .replace(/\\/g, '\\\\')
    .replace(/\0/g, '\\0')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/'/g, "\\'");
  return `'${str}'`;
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1] || '';

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }

    if (!inSingle && !inDouble && !inBacktick) {
      if (ch === '-' && next === '-') {
        inLineComment = true;
        i++;
        continue;
      }
      if (ch === '#') {
        inLineComment = true;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
    }

    if (ch === '\\' && (inSingle || inDouble)) {
      current += ch + next;
      i++;
      continue;
    }

    if (ch === "'" && !inDouble && !inBacktick) {
      if (inSingle && next === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && !inBacktick) {
      inDouble = !inDouble;
    } else if (ch === '`' && !inSingle && !inDouble) {
      inBacktick = !inBacktick;
    } else if (ch === ';' && !inSingle && !inDouble && !inBacktick) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

export async function GET(request: Request) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') || 'export';

    const tablesRaw = await db.$queryRawUnsafe<any[]>('SHOW TABLES');
    const tableNames = tablesRaw.map((r) => String(Object.values(r)[0])).filter(Boolean);

    if (action === 'stats') {
      const stats: Array<{ table: string; rows: number }> = [];
      for (const table of tableNames) {
        const countRes = await db.$queryRawUnsafe<any[]>(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
        stats.push({ table, rows: Number(countRes?.[0]?.cnt || 0) });
      }
      return NextResponse.json({ tables: stats });
    }

    const lines: string[] = [
      '-- CREST INFRATECH MySQL Database Dump',
      `-- Generated at: ${new Date().toISOString()}`,
      'SET NAMES utf8mb4;',
      'SET FOREIGN_KEY_CHECKS = 0;',
      '',
    ];

    for (const table of tableNames) {
      lines.push(`-- Table structure for \`${table}\``);
      const createRes = await db.$queryRawUnsafe<any[]>(`SHOW CREATE TABLE \`${table}\``);
      const createSql = createRes?.[0]?.['Create Table'] || createRes?.[0]?.['Create View'];
      if (createSql) {
        lines.push(`DROP TABLE IF EXISTS \`${table}\`;`);
        lines.push(`${createSql};`);
      }

      const rows = await db.$queryRawUnsafe<any[]>(`SELECT * FROM \`${table}\``);
      if (rows.length > 0) {
        const cols = Object.keys(rows[0]).map((c) => `\`${c}\``).join(', ');
        lines.push(`-- Dumping data for \`${table}\` (${rows.length} rows)`);
        const chunkSize = 50;
        for (let i = 0; i < rows.length; i += chunkSize) {
          const chunk = rows.slice(i, i + chunkSize);
          const valuesSql = chunk
            .map((row) => `(${Object.values(row).map(escapeSqlValue).join(', ')})`)
            .join(',\n  ');
          lines.push(`INSERT INTO \`${table}\` (${cols}) VALUES\n  ${valuesSql};`);
        }
      }
      lines.push('');
    }

    lines.push('SET FOREIGN_KEY_CHECKS = 1;');
    const sqlDump = lines.join('\n');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

    return new NextResponse(sqlDump, {
      status: 200,
      headers: {
        'Content-Type': 'application/sql; charset=utf-8',
        'Content-Disposition': `attachment; filename="crest-mysql-backup-${timestamp}.sql"`,
      },
    });
  } catch (error: any) {
    console.error('[SQL Export] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to export MySQL database' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const sqlText = typeof body?.sqlText === 'string' ? body.sqlText : '';
    if (!sqlText.trim()) {
      return NextResponse.json({ error: 'SQL content is empty' }, { status: 400 });
    }

    const statements = splitSqlStatements(sqlText);
    if (statements.length === 0) {
      return NextResponse.json({ error: 'No valid SQL statements found' }, { status: 400 });
    }

    await db.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
    let executed = 0;
    try {
      for (const stmt of statements) {
        await db.$executeRawUnsafe(stmt);
        executed++;
      }
    } finally {
      await db.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
    }

    DataService.invalidateCache();

    return NextResponse.json({
      success: true,
      executedStatements: executed,
    });
  } catch (error: any) {
    console.error('[SQL Restore] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to restore SQL database' },
      { status: 500 }
    );
  }
}
