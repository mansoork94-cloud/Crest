# Split hosting: web client and API on separate subdomains

The same repository is deployed twice. Environment variables decide what each deployment does.

| Site | Role | Environment variables |
|------|------|-----------------------|
| `crestapi.infratechme.com` | API server (database, `/api/*`) | `CORS_ALLOWED_ORIGINS=https://crest.infratechme.com`<br>`CLIENT_URL=https://crest.infratechme.com`<br>`JWT_SECRET=<long random secret>` |
| `crest.infratechme.com` | Web client (pages) | `NEXT_PUBLIC_API_URL=https://crestapi.infratechme.com` |

Without these variables the app runs as one combined deployment, which is how on-prem installs work.

## How it works

- `src/lib/api-client.ts`: every client call to `/api/...` goes through `apiFetch()`. That function prefixes `NEXT_PUBLIC_API_URL` and sends the session cookie with `credentials: 'include'`.
- `src/middleware.ts` (API server):
  - Answers CORS preflight requests and adds CORS headers for origins listed in `CORS_ALLOWED_ORIGINS`.
  - Redirects any non-`/api` page request to `CLIENT_URL`.
- Login cookie: `crest_session` is set by the API host. `crest.` and `crestapi.` are on the same site (`infratechme.com`), so the browser sends the `SameSite=Lax` cookie on these API calls.

## Important

- `NEXT_PUBLIC_API_URL` is **baked in at build time**. Set it in the client site's environment *before* building, and redeploy after changing it.
- Set the middleware variables on the API site for both the build and the runtime.
- Only the API server uses the database. The client site's own `/api` routes are never called.
- Both sites use build output directory `build`.
