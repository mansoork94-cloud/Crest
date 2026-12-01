# CREST — Deployment & Setup Guide

How the CREST application is hosted and how to deploy, configure, and maintain it.
Keep this up to date for whoever works on it next.

> Secrets (DB password, JWT secret, admin password) are **not** in this document on
> purpose. They live only in Hostinger environment variables. Fill the `<...>`
> placeholders from hPanel.

---

## 1. Overview

CREST is a **Next.js 15 (App Router)** application in a monorepo.

```
repo root
├── server/     # the Next.js app (web client + API routes live together here)
└── mobile/     # mobile apps (android + ios)
```

The **same `server/` code** is deployed **twice** on Hostinger. The two deployments are
identical except for their environment variables — one acts as the web client, the other
as the API/database server.

| Site                        | Role       | Talks to                      |
|-----------------------------|------------|-------------------------------|
| `crest.infratechme.com`     | Web client | `crestapi.infratechme.com`    |
| `crestapi.infratechme.com`  | API server | MySQL database                |

- **GitHub:** `mansoork94-cloud/Crest`, branch `main`
- **Hosting:** Hostinger (Node.js web app hosting + MySQL + phpMyAdmin)
- **Node version:** 22.x

---

## 2. Hostinger build settings (BOTH sites, identical)

In hPanel for each site → **Build / Deployment settings**:

| Setting              | Value           |
|----------------------|-----------------|
| Framework preset     | Next.js         |
| Node version         | 22.x            |
| **Root directory**   | `server`        |
| **Output directory** | `.next`         |
| Build command        | `npm run build` |

> ⚠️ Two mistakes that previously broke the build:
> - Output directory must be exactly `.next` (not `build`). Next.js writes to `.next`.
> - Watch for a stray trailing dot, e.g. `build.` — it silently fails.

Deploy by pushing to `main`, or use **Redeploy** in hPanel.
After changing env vars you must **Redeploy** for them to take effect.

---

## 3. Environment variables

### crest.infratechme.com (web client)
```
NEXT_PUBLIC_API_URL=https://crestapi.infratechme.com
```

### crestapi.infratechme.com (API server)
```
DATABASE_URL=mysql://<DB_USER>:<DB_PASSWORD>@<DB_HOST>:3306/<DB_NAME>
JWT_SECRET=<a long random string>
CORS_ALLOWED_ORIGINS=https://crest.infratechme.com
CLIENT_URL=https://crest.infratechme.com
SESSION_COOKIE_DOMAIN=.infratechme.com
```

**Notes**
- In `DATABASE_URL`, special characters in the password must be URL-encoded.
  For example an `@` in the password becomes `%40`.
- `JWT_SECRET` must be a real random secret (e.g. output of a password generator),
  not a placeholder or a pasted command. Changing it logs everyone out once.
- `SESSION_COOKIE_DOMAIN=.infratechme.com` (leading dot) lets the login cookie work
  across both subdomains — this is what makes the split hosting work.
- The DB user / host / name are in hPanel → Databases. Don't commit them to the repo.

---

## 4. Database

- **Type:** MySQL (the project originally used SQLite — it was migrated).
- **Manage via:** hPanel → Databases → phpMyAdmin.
- Database name, host, and user are shown in hPanel → Databases.

### How the schema is created
The ORM is **Prisma**. A pre-build script `scripts/prisma-db.cjs` detects a
`mysql://` `DATABASE_URL`, generates a MySQL variant of the Prisma schema
(`prisma/schema.mysql.prisma`), then runs `prisma generate` + `prisma db push`.
If the DB is unreachable at build time the build still completes and retries at
runtime (so a momentary DB hiccup doesn't fail the deploy).

### Managing users directly
User rows can be edited in phpMyAdmin. Passwords are **bcrypt** hashes
(start with `$2b$10$`, 60 characters). Helper scripts exist:
- `scripts/set-password.cjs` — reset a user's password from `RESET_EMAIL` / `RESET_PASSWORD`.
- `scripts/create-initial-admin.cjs` — create the first admin from
  `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` if the DB is empty.

---

## 5. How the split hosting works (important)

Many components call `fetch('/api/...')` **directly**, which would hit the web client's
own origin (`crest.infratechme.com`) — where there is no database. To fix this without
editing dozens of call sites, an inline script in **`server/src/app/layout.tsx`** runs
before any app code and rewrites every same-origin `/api/...` request to the API host
(`crestapi.infratechme.com`), adding `credentials: 'include'` so the session cookie is sent.

- If `NEXT_PUBLIC_API_URL` is set, it uses that.
- Otherwise a page served from `crest.<domain>` targets `crestapi.<domain>`.
- On a single-host install, nothing is rewritten.

There is also `server/src/lib/api-client.ts` (`apiFetch` / `apiUrl`) with the same
resolution logic for code that uses it.

**If you ever host everything on one domain**, you can drop the rewrite — it no-ops.

---

## 6. Local development

```
git clone https://github.com/mansoork94-cloud/Crest
cd Crest/server
npm install
npm run dev
```

> On Windows, clone with long paths enabled to avoid path-length errors:
> `git -c core.longpaths=true clone ...`

---

## 7. Deploying a change

1. Commit and push to `main`.
2. Hostinger auto-deploys, or click **Redeploy** on each affected site.
3. **Both** sites run the same code — if you change shared code, redeploy both.
4. If you only changed env vars, just Redeploy (no code change needed).

---

## 8. Outstanding items / security TODO

1. **Login accepts a stored hash as a password** — in `server/src/lib/auth.ts` a bcrypt
   hash passed as the password is treated as valid. Should reject bcrypt-shaped passwords.
2. **Password hashes leak to non-admins** — API responses for user records should strip
   `passwordHash` / `fcmToken` for non-admin callers (a redaction layer was removed).
3. **Rotate secrets** that were exposed during setup:
   - DB password (hPanel → Databases → change password, then update `DATABASE_URL`).
   - Admin account password (in the app).
   - `JWT_SECRET` (set a real random value).
4. **Database external access** — if remote DB tools aren't needed, remove any
   "open to all IPs" rule and rely on Hostinger internal access.

---

## 9. Quick troubleshooting

| Symptom | Likely cause |
|---------|--------------|
| "No output directory found after build" | Output directory not set to `.next` |
| Login returns 401 "Invalid email or password" | Wrong `DATABASE_URL` (DB unreachable → user lookup returns null), or client calling its own origin instead of the API |
| Web login fails but mobile works | Client hitting `crest.` origin instead of `crestapi.` — check the rewrite script in `layout.tsx` is present on the live page |
| Session doesn't persist across subdomains | `SESSION_COOKIE_DOMAIN` missing or wrong |
| Build fails with Prisma P1000 | Wrong DB credentials; build still completes (non-fatal), fix `DATABASE_URL` |
