import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Copy server/.env.example to server/.env and fill it in.",
  );
}

// Prisma 7 talks to PostgreSQL through the `pg` driver adapter.
const adapter = new PrismaPg({ connectionString });

export const prisma = new PrismaClient({ adapter });
