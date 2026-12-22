# Implementation Plan

## Phase 1: Project Setup

- [x] Initialize monorepo structure (`/client`, `/server`)
- [x] Set up Express server with TypeScript
- [x] Set up React app with TypeScript
- [x] Set up PostgreSQL database

## Phase 2: Authentication

- [x] Create login page
- [x] Implement login API endpoint (Better Auth `/api/auth/sign-in/email`)
- [x] Implement session-based authentication middleware (`requireAuth`, `requireAdmin`, `requireTrustedOrigin`)
- [x] Implement logout API endpoint (Better Auth `/api/auth/sign-out`)
- [x] Add route protection on the frontend (redirect to login if unauthenticated)
- [x] Block public sign-up on the server; seed the first admin and a test agent
- Tested: `npm run test:auth-wiring` (5/5) and `npm run test:auth-smoke` (22/22) against the dev server, 2026-12-22.

## Phase 3: User Management

- [x] Create user management page (admin only) (`/users`)
- [x] Implement create agent API endpoint (atomic User + credential Account; role set on the server)
- [x] Implement list users API endpoint (admin only)
- [x] Implement edit user API endpoint (name and email only)
- [x] Implement delete user API endpoint (blocks self-delete, last admin and users with history; revokes sessions)
- [x] Add role-based access control (admin vs agent) on the server and in the UI
- Tested: `tests/users.test.ts`, `tests/authorization.test.ts`, E2E (agent has no Users screen, admin has).

## Phase 4: Tickets

- [x] Create tickets from inbound email (fixture adapter, `npm run demo:inbox`); no manual create endpoint, customers write by email
- [x] Implement list tickets API endpoint (filter by status and category, search, sort by last update, pagination up to 50)
- [x] Implement get ticket API endpoint (messages, history, follow-ups, draft, allowed transitions)
- [x] Implement status and category changes with `version` (409 on a stale version). No agent assignment: all staff handle all tickets (course decision)
- [x] Create ticket list page with filters kept in the URL
- [x] Create ticket detail page (messages as safe text, actions, history)
- [x] Fixed practice data (`npm run demo:seed`): 2 open + 1 resolved, 2 general + 1 refund; rerun is safe
- Tested: `tests/tickets.test.ts`, `tests/inbound.test.ts`, E2E full flow.

## Phase 5: AI Features (mock)

- [x] `AIProvider` interface with a deterministic mock (`AI_MODE=mock`), output validation, input limit and timeout
- [x] Classification suggestion; accepting it is a separate agent action recorded in the audit log
- [x] Summary that cites message ids of the ticket
- [x] Suggested reply from the knowledge base (`KB-LOGIN-01`), or a clarification request when nothing matches
- [x] Polish a draft without changing facts
- [x] Integrate AI features into the ticket detail page, marked as mock
- [ ] Real model (Claude API): optional, not built
- Tested: `tests/ai.test.ts`, E2E (AI failure case).

## Phase 6: Email Integration (mock)

- [x] Inbound service with uniqueness per provider + message id (no duplicates, also in parallel)
- [x] Threading by known message id + matching sender; reply to a closed ticket opens a linked ticket
- [x] Drafts, preview and approval with an idempotency key
- [x] Transactional outbox + separate worker (`MAIL_MODE=mock`), retries, `failed` and `unknown` states, crash recovery without resending
- [x] Admin view of failed/unknown outbox items with manual requeue
- [ ] Real email provider (SendGrid/Mailgun) and inbound webhook: optional, not built
- Tested: `tests/outbox.test.ts`, `tests/inbound.test.ts`, E2E (double click, worker recovery).

## Phase 7: Dashboard

- [x] Create dashboard page with counts by status from the database
- [x] Add tickets by category breakdown
- [x] Add recently updated open tickets
- [x] Cards open the matching filtered ticket list
- Tested: `tests/tickets.test.ts` (counts equal filtered lists), E2E (card opens the filtered list).

## Phase 8: Quality, Tests & Handoff

- [x] Input validation (Zod) and consistent error responses across all endpoints
- [x] Loading, empty and error states on the frontend (not covered by automated tests)
- [x] Technical logs with request id, ticket id, action, duration and result; no secrets or message bodies
- [x] Isolated test environment (`helpdesk_test`, API 3101, client 5174) and runners that refuse the dev database
- [x] Integration tests (61) and Playwright browser tests (4) with reports and traces on failure
- [x] Authorization audit with findings, fixes and re-tests (`docs/auth-security-audit.md`)
- [x] Docker Compose for the databases (dev + test)
- [x] Data Grid evidence: 4 items with screenshots (`docs/data-grid.md`, `docs/datagrid/`)
- [ ] Dockerfiles and deployment configuration: not built (optional; requirements in README.md)
