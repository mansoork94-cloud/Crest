#!/usr/bin/env node
// Sets (or resets) one user's password directly in the database.
// Run from the server/ folder so it uses that app's Prisma client and DATABASE_URL.
//
//   RESET_EMAIL=you@example.com RESET_PASSWORD=NewStrongPass node ../scripts/set-password.cjs
//
// If the user does not exist it is created as an active admin, so this also
// gives you a way back in when no account works.

const path = require('path');
const bcrypt = require(path.join(process.cwd(), 'node_modules', 'bcryptjs'));
const { PrismaClient } = require(path.join(process.cwd(), 'node_modules', '@prisma/client'));

async function main() {
  const email = (process.env.RESET_EMAIL || '').trim().toLowerCase();
  const password = process.env.RESET_PASSWORD || '';
  if (!email || !password) {
    throw new Error('Set RESET_EMAIL and RESET_PASSWORD.');
  }
  if (password.length < 8) {
    throw new Error('RESET_PASSWORD must be at least 8 characters.');
  }

  const db = new PrismaClient();
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      await db.user.update({
        where: { email },
        data: { passwordHash, status: 'active' },
      });
      console.log(`Password updated for ${email} (role: ${existing.role}, status set to active).`);
    } else {
      await db.user.create({
        data: {
          email,
          passwordHash,
          firstName: 'Admin',
          lastName: '',
          displayName: 'Administrator',
          role: 'admin',
          status: 'active',
          dutyStatus: 'on-duty',
        },
      });
      console.log(`User ${email} did not exist; created it as an active admin.`);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error('set-password failed:', err.message || err);
  process.exit(1);
});
