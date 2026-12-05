# CLAUDE.md

Helpdesk: an AI-powered support ticket system (course: Mobile Apps Development, Assignment 1, Phase 1: Project Setup).
Scope and later phases: `project-scope.md`, `tech-stack.md`, `implementation-plan.md`.

## Project structure

```
compose.yaml            PostgreSQL 17 in Docker (container solaris-helpdesk-db, host port 5433)
.env.example            env var names + sample values; copy to .env in the root (never commit .env)
client/                 React 19 + TypeScript + Vite, Tailwind CSS 4, React Router
  src/main.tsx          entry, wraps the app in BrowserRouter
  src/App.tsx           nav + routes: / (HomePage), /health (HealthPage)
  src/pages/            HomePage calls GET /api/hello; HealthPage calls /api/health and /api/db-status
  vite.config.ts        dev proxy: /api -> http://localhost:3001
server/                 Node.js + Express 5 + TypeScript (run with tsx in dev)
  src/index.ts          starts the server on PORT (default 3001)
  src/app.ts            Express app and routes: /api/hello, /api/health, /api/db-status
  src/db.ts             shared Prisma client (adapter-pg), loads ../.env
  src/db-check.ts       Prisma write + read test (synthetic sample ticket)
  prisma.config.ts      Prisma 7 config, DATABASE_URL from env
  prisma/schema.prisma  Ticket model + TicketStatus / TicketCategory enums
  prisma/migrations/    SQL migrations (committed)
  generated/prisma/     generated Prisma client (gitignored, created by npm install / prisma generate)
docs/                   test results and screenshots used by README.md
```

## Commands

```bash
# one-time setup
cp .env.example .env              # then set POSTGRES_PASSWORD and the same password in DATABASE_URL
docker compose up -d              # start PostgreSQL
cd server && npm ci && npx prisma migrate deploy && cd ..
cd client && npm ci && cd ..

# development (two terminals)
cd server && npm run dev          # http://localhost:3001
cd client && npm run dev          # http://localhost:5173 (Vite picks 5174 if 5173 is taken)

# database
cd server && npm run db:check     # Prisma write/read test, prints RESULT: PASS
cd server && npm run prisma:migrate -- --name <name>   # new migration after a schema change
docker compose down               # stop DB, data is kept
docker compose down -v            # stop DB and DELETE the data volume

# checks
cd server && npm run typecheck && npm run build
cd client && npm run build && npm run lint
```

## Conventions

- Every function, component and test gets a short Hebrew comment explaining what it does.
- Secrets only in the root `.env` (gitignored). Never put real passwords or keys in code or in `.env.example`.
- Prisma packages are pinned to the stable 7.10.1. npm's `latest` tag for `prisma` currently points to an 8.0.0 RC; do not upgrade to it.
- Mark tasks in `implementation-plan.md` as done only after they were actually tested.
- Phases 2-8 (auth, users, full ticket CRUD, AI, email, dashboard) are not implemented yet.
