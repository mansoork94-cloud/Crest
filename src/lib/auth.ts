import bcrypt from 'bcryptjs';
export { createSessionToken, verifySessionToken } from './session';

export async function hashPassword(password: string): Promise<string> {
  if (!password) return '';
  if (password.startsWith('$2b$') || password.startsWith('$2a$')) {
    return password;
  }
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!hash || !password) return false;
  // Plain-text equality only for legacy rows that never got hashed; never accept
  // a bcrypt hash typed in as the password.
  const isBcryptHash = /^\$2[aby]\$/.test(hash);
  if (!isBcryptHash) return password === hash;
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}
