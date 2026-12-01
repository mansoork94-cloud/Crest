# Split hosting: web client and API on separate subdomains

The `server/` app can be deployed twice. Environment variables decide what each deployment does.

| Site | Role | Environment variables |
|------|------|-----------------------|
| `crestapi.infratechme.com` | API server (MySQL database, `/api/*`) | `CORS_ALLOWED_ORIGINS=https://crest.infratechme.com`<br>`CLIENT_URL=https://crest.infratechme.com`<br>`DATABASE_URL=mysql://...`<br>`JWT_SECRET=<long random secret>` |
| `crest.infratechme.com` | Web client (pages) | `NEXT_PUBLIC_API_URL=https://crestapi.infratechme.com` |

Without these variables the app runs as one combined deployment (standard on-prem install).

## How it works

- `server/src/lib/api-client.ts`: `apiFetch()` prefixes `NEXT_PUBLIC_API_URL` and sends the session cookie with `credentials: 'include'`.
- `server/src/middleware.ts` (API server):
  - Answers CORS preflight requests and adds CORS headers for origins listed in `CORS_ALLOWED_ORIGINS`.
  - Redirects any non-`/api` page request to `CLIENT_URL`.
  - Protects `/api/*` routes with `crest_session` cookie validation.
- Login cookie: `crest_session` is set by the API host. `crest.` and `crestapi.` share the parent domain (`infratechme.com`), so the browser sends the cookie automatically.
