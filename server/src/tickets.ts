import { prisma } from "./db.js";

/**
 * Phase 1 connection test: write one synthetic ticket and read it back.
 * Used both by the `npm run db:check` script and by POST /api/db-check.
 */
export async function writeAndReadSampleTicket() {
  const written = await prisma.ticket.create({
    data: {
      title: "פנייה לדוגמה – בדיקת חיבור",
      description:
        "רשומה סינתטית שנוצרה אוטומטית כדי לוודא ש־Prisma כותב וקורא מ־PostgreSQL.",
      status: "OPEN",
      category: "TECHNICAL_QUESTION",
    },
  });

  const readBack = await prisma.ticket.findUnique({ where: { id: written.id } });
  const totalTickets = await prisma.ticket.count();

  return { ok: readBack !== null, written, readBack, totalTickets };
}
