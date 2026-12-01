#!/usr/bin/env node
// Creates the first admin account in an EMPTY database, from environment variables:
//   INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD
// Does nothing if either is unset or if any user already exists, so it is safe to
// leave in the build. Remove the two variables once you have logged in.

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

async function main() {
  const email = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD || '';
  if (!email || !password) return;

  const db = new PrismaClient();
  try {
    const count = await db.user.count();
    if (count > 0) {
      console.log(`Initial admin: skipped (${count} users already exist).`);
      return;
    }
    if (password.length < 10) {
      throw new Error('INITIAL_ADMIN_PASSWORD must be at least 10 characters.');
    }
    await db.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        firstName: 'Admin',
        lastName: '',
        displayName: 'Administrator',
        role: 'admin',
        status: 'active',
        dutyStatus: 'on-duty',
      },
    });
    console.log(`Initial admin: created ${email}.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error('Initial admin failed:', err.message || err);
  process.exit(1);
});
