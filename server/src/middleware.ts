import { NextResponse, type NextRequest } from 'next/server';
import { verifySessionToken } from '@/lib/session';

// Public pages that must be reachable without a session.
const PUBLIC_PAGE_PATHS = ['/privacy-policy', '/privacy-policy.html'];

// API routes reachable without a session.
const PUBLIC_API_ROUTES = [
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/auth/signup',
  '/api/db/companyProfile/main',
];
// API routes that additionally require the admin role.
const ADMIN_API_PREFIXES = ['/api/db/reset'];

// Split hosting (client and API on different subdomains) is controlled by env vars:
//   CORS_ALLOWED_ORIGINS  comma-separated origins allowed to call /api with cookies,
//   CLIENT_URL             when set on the API server, non-/api requests are redirected there.
// With none of them set, the app behaves as a single combined deployment.

const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

const clientUrl = (process.env.CLIENT_URL || '').replace(/\/$/, '');

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // The privacy policy is a public legal page and never requires authentication.
  if (PUBLIC_PAGE_PATHS.includes(pathname)) {
    return NextResponse.next();
  }

  // ZKTeco ADMS / iClock hardware push endpoints must bypass session auth & client redirects
  if (pathname.startsWith('/iclock/')) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    const origin = request.headers.get('origin');
    const allowed = origin && allowedOrigins.includes(origin);
    const withCors = (response: NextResponse) => {
      if (allowed) {
        for (const [key, value] of Object.entries(corsHeaders(origin))) {
          response.headers.set(key, value);
        }
      }
      return response;
    };

    if (request.method === 'OPTIONS') {
      return new NextResponse(null, {
        status: allowed ? 204 : 403,
        headers: allowed ? corsHeaders(origin) : {},
      });
    }

    // Never trust identity headers sent by the caller; set them only from a verified session.
    const forwarded = new Headers(request.headers);
    forwarded.delete('x-crest-uid');
    forwarded.delete('x-crest-role');

    if (!PUBLIC_API_ROUTES.includes(pathname.replace(/\/$/, ''))) {
      const token = request.cookies.get('crest_session')?.value;
      const session = token ? await verifySessionToken(token) : null;
      if (!session) {
        return withCors(NextResponse.json({ error: 'Not signed in' }, { status: 401 }));
      }
      if (ADMIN_API_PREFIXES.some((p) => pathname.startsWith(p)) && session.role !== 'admin') {
        return withCors(NextResponse.json({ error: 'Admin only' }, { status: 403 }));
      }
      forwarded.set('x-crest-uid', String(session.uid || ''));
      forwarded.set('x-crest-role', String(session.role || ''));
    }

    return withCors(NextResponse.next({ request: { headers: forwarded } }));
  }

  // API-only deployment: send people who open a page here to the web client.
  if (clientUrl) {
    return NextResponse.redirect(`${clientUrl}${pathname}${search}`, 307);
  }

  return withCors(NextResponse.next());
}

export const config = {
  // Skip Next.js internals and static files so they are always served directly.
  matcher: [
    '/((?!_next|favicon\\.ico|sw\\.js|workbox-.*|manifest\\.json|icons/|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|js|css|txt|woff2?))$).*',
  ],
};
