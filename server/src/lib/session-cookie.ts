// Options for the crest_session cookie.
//
// In split hosting (client on crest.infratechme.com, API on crestapi.infratechme.com)
// the browser only keeps the session when the cookie belongs to the shared parent
// domain. Set SESSION_COOKIE_DOMAIN=.infratechme.com on the API deployment.
// Leave it unset for a single-host / on-prem install, where the cookie stays host-only.

const COOKIE_NAME = 'crest_session';

const cookieDomain = (process.env.SESSION_COOKIE_DOMAIN || '').trim() || undefined;

export { COOKIE_NAME };

export function sessionCookieOptions(isHttps: boolean) {
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  };
}

export function clearedSessionCookieOptions() {
  return {
    httpOnly: true,
    expires: new Date(0),
    path: '/',
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  };
}
