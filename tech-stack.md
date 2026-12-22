# Tech Stack

## Frontend

- React 19 with TypeScript (Vite)
- Tailwind CSS 4
- React Router
- React Hook Form + Zod for form validation
- Better Auth React client (`better-auth/react`)

## Backend

- Node.js 24 with Express 5 and TypeScript (run with tsx in development). The course deck uses Bun; this project stays on Node.js, as Assignment 2 allows, and the deck's `bun run` commands map to `npm run`.
- Better Auth 1.7 with the Prisma adapter and database sessions (cookie + `Session` table, `cookieCache` off)
- Zod 4 for request validation; JSON-lines technical logs with an allowlist of fields (no secrets or message bodies)

## Database

- PostgreSQL 17 in Docker (`compose.yaml`, host port 5433)

## ORM

- Prisma 7 (pinned to 7.10.1) with `@prisma/adapter-pg`

## AI

- `AIProvider` interface with a deterministic mock (`AI_MODE=mock`, the only mode built). Output is validated with Zod, input is limited to 8000 characters, and calls time out (`AI_TIMEOUT_MS`, default 3000). Claude API is a possible later provider behind the same interface.
- Knowledge base: JSON files in `server/fixtures/kb` with id and version.

## Email

- Inbound: fixture adapter + `npm run demo:inbox` (no public webhook).
- Outbound: transactional outbox + separate worker (`npm run dev:outbox`), `MAIL_MODE=mock`. The mock provider is idempotent per outbox item. SendGrid/Mailgun remain a possible later adapter.

## Testing

- Integration: `node:test` + tsx against an isolated stack (`helpdesk_test` on port 55433, API on 3101).
- Browser: Playwright 1.66.1 (Chromium) against API 3101 + client 5174 + worker.
- Runners in `server/scripts/` refuse the dev database and busy ports.

## Deployment

- Not deployed. Requirements for a deployment (HTTPS, separate env, migrations, two processes) are listed in README.md.
