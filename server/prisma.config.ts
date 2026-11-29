// Prisma 7 configuration. DATABASE_URL is read from the environment
// (loaded from server/.env by dotenv – copy .env.example to .env).
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
