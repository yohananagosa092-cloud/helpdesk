# AI-Powered Ticket Management System

## Problem

We receive hundreds of support emails daily. Our agents manually read, classify, and respond to each ticket — which is slow and leads to impersonal, canned responses.

## Solution

Build a ticket management system that uses AI to automatically classify, respond to, and route support tickets — delivering faster, more personalized responses to students while freeing up agents for complex issues.

## Features

- Receive support emails and create tickets
- Auto-generate human-friendly responses using a knowledge base
- Ticket list with filtering and sorting
- Ticket detail view
- AI-powered ticket classification 
- AI summaries
- AI-suggested replies
- User management (admin only)
- Dashboard to view and manage all tickets

## Ticket Statuses

- Open
- Resolved
- Closed

## Ticket Categories

- General Question
- Technical Question
- Refund Request

## User Roles

- **Admin**: Deployed with the system. Can create and manage agents.
- **Agent**: Created by admin. Can view and manage tickets.

## Authentication decisions (Assignment 2, course decision)

- Internal staff accounts only, with exactly two roles: `admin` and `agent`. No `requester` role: customers write by email and never get an account.
- The first admin is created by a seed script; after that, only an admin creates agents. Public sign-up is blocked on the server.
- All admins and agents see and handle all tickets. Only admins manage users.
- Better Auth with database sessions stored in PostgreSQL through Prisma. The browser holds only the session cookie (HttpOnly). `cookieCache` is off, so sign-out or a deleted account takes effect on the next request.
- No JWT path, and no password or token is stored by hand in `localStorage`.
- The role comes only from the database. A `role` field sent by the client is ignored.
- Write requests (`POST`/`PUT`/`PATCH`/`DELETE`) must come from the client origin (`CLIENT_ORIGIN`); missing or foreign `Origin` gets 403.

## Ticket model and workflow (Assignment 2, as built)

- Entities: `Ticket` (subject, requester email, category, status, dates, `version`, optional `parentTicketId`), `Message` (inbound/outbound, unique per provider + external message id), `AuditEvent` (action, time, actor: staff user or `system`), `Draft` (one per agent per ticket), `Outbox` (one per approved outbound message), `MockMailbox` (results of the mock mail provider).
- Status transitions: open → resolved, resolved → open, resolved → closed. Closed is final. Every change sends the current `version`; a stale version gets 409. Tickets and their history are never deleted.
- Incoming email creates an open `general_question` ticket. A reply joins a ticket only when it cites a known message id **and** comes from the requester's address. A reply to a closed ticket opens a new ticket linked by `parentTicketId`.
- Replies: draft → preview → approve. Approval stores the message and the outbox item in one transaction, keyed by a client request id (a double click creates one item). The recipient comes from the ticket on the server. A separate worker sends; `sent` is set only after the provider confirms. An unknown outcome is never resent automatically; an admin reviews it.
- AI is advice only: classify, summarize, suggest a reply from the knowledge base (`server/fixtures/kb`, ids + versions, e.g. `KB-LOGIN-01`) and polish a draft. Nothing changes or is sent without an agent's action. Without matching knowledge it suggests a clarification request.
- Required path runs locally with `MAIL_MODE=mock` and `AI_MODE=mock`, marked in the UI. A real mail provider, a real model and public deployment are optional extensions and were not built.
- Users: admin lists, creates (role always agent), edits name/email and deletes users. Self-delete, deleting the last admin and deleting a user with ticket history are refused with 409.
