// Base URL of the CREST API server.
//
// Resolution order:
//   1. NEXT_PUBLIC_API_URL baked in at build time (the normal split-hosting config).
//   2. Browser fallback: a page served from crest.<domain> calls crestapi.<domain>.
//      This keeps the split working even if the build-time variable was missing.
//   3. Same origin (single host / on-prem install).

function resolveApiBase(): string {
  const configured = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');
  if (configured) return configured;

  if (typeof window !== 'undefined') {
    const { protocol, host, hostname } = window.location;
    // e.g. crest.infratechme.com -> crestapi.infratechme.com
    if (hostname.startsWith('crest.') && !hostname.startsWith('crestapi.')) {
      return `${protocol}//${host.replace(/^crest\./, 'crestapi.')}`;
    }
  }
  return '';
}

export const API_BASE_URL = resolveApiBase();

export function apiUrl(path: string): string {
  const base = resolveApiBase();
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

// fetch() for CREST API routes: resolves the path against the API base and
// sends the session cookie even when the API lives on another subdomain.
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(apiUrl(path), { credentials: 'include', ...init });
}
