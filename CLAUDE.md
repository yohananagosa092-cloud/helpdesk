# CLAUDE.md

Helpdesk: an AI-powered support ticket system (course: Mobile Apps Development). Assignment 1 (setup) is done; Assignment 2 (full system) is in progress on branch `assignment-2`, following the course deck `Helpdesk_Claude_Code_Cookbook_HE` recipes A01-A27, E01-E14a, T01-T02, Q01-Q04.
Scope and later phases: `project-scope.md`, `tech-stack.md`, `implementation-plan.md`.

## Project structure

```
compose.yaml            PostgreSQL 17 in Docker (container solaris-helpdesk-db, host port 5433)
.env.example            env var names + sample values; copy to .env in the root (never commit .env)
client/                 React 19 + TypeScript + Vite, Tailwind CSS 4, React Router
  src/main.tsx          entry, wraps the app in BrowserRouter
  src/App.tsx           nav (user name, role, sign-out) + routes; /login public, the rest behind RequireAuth / RequireAdmin
  src/lib/auth-client.ts Better Auth React client (cookie only, nothing in localStorage)
  src/lib/api.ts        fetch helper with credentials; throws ApiError(status)
  src/auth/             AuthProvider (user from GET /api/me) and route guards
  src/pages/            HomePage calls GET /api/hello; HealthPage calls /api/health and /api/db-status
  vite.config.ts        dev proxy: /api -> http://localhost:3001
server/                 Node.js + Express 5 + TypeScript (run with tsx in dev)
  src/index.ts          starts the server on PORT (default 3001)
  src/app.ts            Express app. Order: CORS -> /api/auth/{*any} (Better Auth) -> express.json -> requireTrustedOrigin -> routes -> 404 -> error handler
  src/auth.ts           Better Auth options: sign-up disabled, cookieCache off, role is input:false, trustedOrigins
  src/middleware/auth.ts requireAuth (401, role re-read from DB), requireAdmin (403), requireTrustedOrigin (403 on writes)
  src/services/accounts.ts createStaffAccount / ensureStaffAccount: User + credential Account in one transaction
  src/seed.ts           seed:admin / seed:agent from SEED_* in .env, safe to rerun
  scripts/              test:auth-wiring and test:auth-smoke (run against a running server)
  src/db.ts             shared Prisma client (adapter-pg), loads ../.env
  src/db-check.ts       Prisma write + read test (synthetic sample ticket)
  prisma.config.ts      Prisma 7 config, DATABASE_URL from env
  prisma/schema.prisma  Ticket + enums; Better Auth models User (role admin|agent), Session, Account, Verification
  prisma/migrations/    SQL migrations (committed)
  generated/prisma/     generated Prisma client (gitignored, created by npm install / prisma generate)
docs/                   test results and screenshots used by README.md
```

## Commands

```bash
# one-time setup
cp .env.example .env              # then set POSTGRES_PASSWORD and the same password in DATABASE_URL
docker compose up -d              # start PostgreSQL
cd server && npm ci && npx prisma migrate deploy && npm run seed:admin && npm run seed:agent && cd ..
cd client && npm ci && cd ..

# development (two terminals)
cd server && npm run dev          # http://localhost:3001
cd client && npm run dev          # http://localhost:5173 (Vite picks 5174 if 5173 is taken)

# database
cd server && npm run db:check     # Prisma write/read test, prints RESULT: PASS
cd server && npm run db:status    # migration status
cd server && npm run prisma:migrate -- --name <name>   # new migration after a schema change
docker compose down               # stop DB, data is kept
docker compose down -v            # stop DB and DELETE the data volume

# checks
cd server && npm run typecheck && npm run build
cd server && npm run test:auth-wiring && npm run test:auth-smoke   # needs the dev server running
cd client && npm run build && npm run lint
```

## Conventions

- Every function, component and test gets a short Hebrew comment explaining what it does.
- Secrets only in the root `.env` (gitignored). Never put real passwords or keys in code or in `.env.example`.
- Prisma packages are pinned to the stable 7.10.1. npm's `latest` tag for `prisma` currently points to an 8.0.0 RC; do not upgrade to it.
- Mark tasks in `implementation-plan.md` as done only after they were actually tested.
- Auth rules: only roles admin and agent; public sign-up stays blocked (never reopen it for a seed); the role is never taken from the client; every write route goes through requireTrustedOrigin; never disable Better Auth CSRF/origin checks.
- Create accounts only through `services/accounts.ts` (atomic User + Account).
- Do not read or print values from `.env`; scripts read them at runtime and print only names and results.
- The deck uses Bun and port 3000; here it is Node/npm and API port 3001 (client 5173, Vite proxies /api).
- Done in Assignment 2: stage 1 (A01-A23 auth). Next: E01-E06 (tickets, fixtures, list, details, statuses, dashboard).
