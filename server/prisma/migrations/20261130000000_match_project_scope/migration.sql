-- Align ticket statuses and categories with project-scope.md
--   statuses:   Open, Resolved, Closed
--   categories: General Question, Technical Question, Refund Request
-- Existing rows are mapped to the new values instead of being dropped.

ALTER TABLE "Ticket" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Ticket" ALTER COLUMN "category" DROP DEFAULT;

-- TicketStatus: remove IN_PROGRESS (mapped to OPEN)
CREATE TYPE "TicketStatus_new" AS ENUM ('OPEN', 'RESOLVED', 'CLOSED');
ALTER TABLE "Ticket" ALTER COLUMN "status" TYPE "TicketStatus_new"
  USING (CASE "status"::text WHEN 'IN_PROGRESS' THEN 'OPEN' ELSE "status"::text END)::"TicketStatus_new";
DROP TYPE "TicketStatus";
ALTER TYPE "TicketStatus_new" RENAME TO "TicketStatus";

-- TicketCategory: TECHNICAL -> TECHNICAL_QUESTION, BILLING -> REFUND_REQUEST, everything else -> GENERAL_QUESTION
CREATE TYPE "TicketCategory_new" AS ENUM ('GENERAL_QUESTION', 'TECHNICAL_QUESTION', 'REFUND_REQUEST');
ALTER TABLE "Ticket" ALTER COLUMN "category" TYPE "TicketCategory_new"
  USING (CASE "category"::text
           WHEN 'TECHNICAL' THEN 'TECHNICAL_QUESTION'
           WHEN 'BILLING'   THEN 'REFUND_REQUEST'
           ELSE 'GENERAL_QUESTION'
         END)::"TicketCategory_new";
DROP TYPE "TicketCategory";
ALTER TYPE "TicketCategory_new" RENAME TO "TicketCategory";

ALTER TABLE "Ticket" ALTER COLUMN "status" SET DEFAULT 'OPEN';
ALTER TABLE "Ticket" ALTER COLUMN "category" SET DEFAULT 'GENERAL_QUESTION';
