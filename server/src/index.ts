import "dotenv/config";
import cors from "cors";
import express from "express";
import { prisma } from "./db.js";
import { writeAndReadSampleTicket } from "./tickets.js";

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173" }));
app.use(express.json());

// Simple call from the client: proves client ↔ server works.
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "helpdesk-server", time: new Date().toISOString() });
});

// Phase 1 DB test: write a synthetic ticket and read it back.
app.post("/api/db-check", async (_req, res) => {
  try {
    res.json(await writeAndReadSampleTicket());
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: "Database check failed" });
  }
});

// Read-only list, useful for seeing what is stored.
app.get("/api/tickets", async (_req, res) => {
  try {
    res.json(await prisma.ticket.findMany({ orderBy: { id: "desc" }, take: 50 }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load tickets" });
  }
});

app.listen(port, () => {
  console.log(`Helpdesk server listening on http://localhost:${port}`);
});
