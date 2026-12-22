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
