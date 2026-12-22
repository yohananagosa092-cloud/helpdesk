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

## Database

- PostgreSQL 17 in Docker (`compose.yaml`, host port 5433)

## ORM

- Prisma 7 (pinned to 7.10.1) with `@prisma/adapter-pg`

## AI

- Claude API (Anthropic) for ticket classification, summaries, and suggested replies

## Email

- SendGrid or Mailgun for outbound replies and inbound webhooks

## Deployment

- Docker + cloud provider (AWS, Railway, Fly.io, etc.)
