// Session token helpers (jose only, so they also run in middleware / edge runtime).
import { SignJWT, jwtVerify } from 'jose';

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'crest-on-premises-jwt-secret-key-change-in-production-123456'
);

export async function createSessionToken(payload: { uid: string; email: string; role: string }): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_SECRET);
}

export async function verifySessionToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as { uid: string; email: string; role: string };
  } catch {
    return null;
  }
}
