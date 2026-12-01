// Base URL of the CREST API server.
// Empty (default) = same origin, so one deployment serves both pages and API.
// Set NEXT_PUBLIC_API_URL (e.g. https://crestapi.infratechme.com) at build time
// to make the web client call a separately hosted API server.
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

// fetch() for CREST API routes: resolves the path against API_BASE_URL and
// sends the session cookie even when the API lives on another subdomain.
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(apiUrl(path), { credentials: 'include', ...init });
}
