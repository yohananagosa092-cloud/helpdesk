// Run with: npm run db:check
// Writes a sample ticket through Prisma and reads it back, printing the result.
import { prisma } from "./db.js";
import { writeAndReadSampleTicket } from "./tickets.js";

async function main() {
  console.log("Connecting to PostgreSQL through Prisma…");
  const result = await writeAndReadSampleTicket();

  console.log("\n✔ Wrote ticket:");
  console.log(result.written);
  console.log("\n✔ Read it back:");
  console.log(result.readBack);
  console.log(`\nTickets in the database now: ${result.totalTickets}`);

  if (!result.ok) {
    throw new Error("Ticket was written but could not be read back");
  }
  console.log("\nDB CHECK PASSED");
}

main()
  .catch((err) => {
    console.error("\nDB CHECK FAILED:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
