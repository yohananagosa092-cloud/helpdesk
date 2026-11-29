# Helpdesk – instructions for Claude Code

Support-ticket system (course project, Phase 1 = project setup). Answer the developer in Hebrew; code and commands in English.

## Project structure
```
helpdesk/
├── client/                 React 19 + TypeScript + Vite + Tailwind CSS 4 + React Router 8
│   ├── src/main.tsx        router: "/" (Home) and "/db-check" (DbCheck)
│   ├── src/App.tsx         layout + nav
│   └── src/pages/          Home.tsx (calls GET /api/health), DbCheck.tsx (calls POST /api/db-check)
├── server/                 Node 24 + Express 5 + TypeScript (tsx) + Prisma 7
│   ├── src/index.ts        routes: GET /api/health, POST /api/db-check, GET /api/tickets
│   ├── src/db.ts           PrismaClient with the pg driver adapter (reads DATABASE_URL)
│   ├── src/tickets.ts      writeAndReadSampleTicket()
│   ├── src/db-check.ts     CLI test: write + read a sample ticket
│   ├── prisma/schema.prisma   model Ticket + enums TicketStatus, TicketCategory
│   ├── prisma/migrations/     init migration (generated from the schema)
│   ├── prisma.config.ts    Prisma 7 config (datasource url from env)
│   └── .env.example        copy to .env (never commit .env)
├── compose.yaml            PostgreSQL 17 in Docker, named volume helpdesk-pgdata
├── docs/                   project-scope.md, tech-stack.md, implementation-plan.md, screenshots/, test-results/
├── scripts/verify-docker.ps1  full Docker + migration + write/read + restart check
└── README.md               setup, run commands, submission checks
```

## Commands
```bash
# database
docker compose --env-file server/.env up -d --wait   # start PostgreSQL (db "helpdesk", port 5432)
powershell -ExecutionPolicy Bypass -File scripts/verify-docker.ps1   # full Docker + Prisma check
docker compose down                  # stop, keep data

# server (cd server)
npm install
cp .env.example .env
npx prisma generate
npx prisma migrate deploy            # apply migrations (or: npx prisma migrate dev)
npm run db:check                     # write + read a sample ticket
npm run dev                          # http://localhost:3000

# client (cd client)
npm install
npm run dev                          # http://localhost:5173
npm run build
```

## Rules
- Phase 1 only: no auth, no roles, no full ticket management, no AI, no email.
- Never commit `.env` or real secrets; keep `.env.example` updated when adding variables.
- Prisma: change `schema.prisma`, then create a migration (`prisma migrate dev --name <name>`); never edit the DB by hand.
- Server routes live under `/api/*`; the client dev server proxies them to port 3000.
- Keep the UI in Hebrew (RTL).
