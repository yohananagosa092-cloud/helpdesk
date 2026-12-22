-- מטלה 2, מתכון E01: פניות, הודעות, יומן פעולות, טיוטות ותור שליחה.
-- המיגרציה שומרת נתונים קיימים: משנה שמות של ערכי enum ועמודות במקום למחוק ולהוסיף,
-- ומעבירה את גוף הפנייה הישן (Ticket.body) להודעה נכנסת בטבלת Message לפני הסרת העמודה.

-- 1. ערכי המצבים והקטגוריות באותיות קטנות (שינוי שם, השורות הקיימות מתעדכנות אוטומטית)
ALTER TYPE "TicketStatus" RENAME VALUE 'OPEN' TO 'open';
ALTER TYPE "TicketStatus" RENAME VALUE 'RESOLVED' TO 'resolved';
ALTER TYPE "TicketStatus" RENAME VALUE 'CLOSED' TO 'closed';
ALTER TYPE "TicketCategory" RENAME VALUE 'GENERAL_QUESTION' TO 'general_question';
ALTER TYPE "TicketCategory" RENAME VALUE 'TECHNICAL_QUESTION' TO 'technical_question';
ALTER TYPE "TicketCategory" RENAME VALUE 'REFUND_REQUEST' TO 'refund_request';

-- 2. enums חדשים
CREATE TYPE "MessageDirection" AS ENUM ('inbound', 'outbound');
CREATE TYPE "ActorType" AS ENUM ('staff', 'system');
CREATE TYPE "OutboxStatus" AS ENUM ('pending', 'processing', 'sent', 'failed', 'unknown');

-- 3. Ticket: senderEmail הופך ל-requesterEmail (שינוי שם, בלי אובדן), ונוספות גרסה ופנייה קודמת
ALTER TABLE "Ticket" RENAME COLUMN "senderEmail" TO "requesterEmail";
ALTER TABLE "Ticket" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Ticket" ADD COLUMN "parentTicketId" INTEGER;
ALTER TABLE "Ticket" ALTER COLUMN "status" SET DEFAULT 'open';
ALTER TABLE "Ticket" ALTER COLUMN "category" SET DEFAULT 'general_question';

-- 4. טבלאות חדשות
CREATE TABLE "Message" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "direction" "MessageDirection" NOT NULL,
    "fromEmail" TEXT NOT NULL,
    "toEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalMessageId" TEXT,
    "inReplyTo" TEXT,
    "authorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuditEvent" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER,
    "action" TEXT NOT NULL,
    "actorType" "ActorType" NOT NULL,
    "actorUserId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Draft" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Draft_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Outbox" (
    "id" SERIAL NOT NULL,
    "messageId" INTEGER NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "leaseUntil" TIMESTAMP(3),
    "lastError" TEXT,
    "providerMessageId" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Outbox_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MockMailbox" (
    "id" SERIAL NOT NULL,
    "outboxId" INTEGER NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "toEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "inReplyTo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MockMailbox_pkey" PRIMARY KEY ("id")
);

-- 5. העברת הנתונים הישנים: גוף כל פנייה קיימת הופך להודעה נכנסת אחת
INSERT INTO "Message" ("ticketId", "direction", "fromEmail", "toEmail", "subject", "body", "provider", "externalMessageId", "createdAt")
SELECT "id", 'inbound', "requesterEmail", 'support@helpdesk.local', "subject", "body", 'legacy', 'legacy-ticket-' || "id", "createdAt"
FROM "Ticket";

ALTER TABLE "Ticket" DROP COLUMN "body";

-- 6. אינדקסים ואילוצי ייחודיות
CREATE INDEX "Ticket_updatedAt_id_idx" ON "Ticket"("updatedAt", "id");
CREATE INDEX "Ticket_status_idx" ON "Ticket"("status");
CREATE INDEX "Ticket_category_idx" ON "Ticket"("category");
CREATE INDEX "Ticket_parentTicketId_idx" ON "Ticket"("parentTicketId");
CREATE INDEX "Message_ticketId_createdAt_idx" ON "Message"("ticketId", "createdAt");
CREATE INDEX "Message_externalMessageId_idx" ON "Message"("externalMessageId");
CREATE UNIQUE INDEX "Message_provider_externalMessageId_key" ON "Message"("provider", "externalMessageId");
CREATE INDEX "AuditEvent_ticketId_createdAt_idx" ON "AuditEvent"("ticketId", "createdAt");
CREATE UNIQUE INDEX "Draft_ticketId_authorId_key" ON "Draft"("ticketId", "authorId");
CREATE UNIQUE INDEX "Outbox_messageId_key" ON "Outbox"("messageId");
CREATE UNIQUE INDEX "Outbox_clientRequestId_key" ON "Outbox"("clientRequestId");
CREATE INDEX "Outbox_status_id_idx" ON "Outbox"("status", "id");
CREATE UNIQUE INDEX "MockMailbox_outboxId_key" ON "MockMailbox"("outboxId");
CREATE UNIQUE INDEX "MockMailbox_providerMessageId_key" ON "MockMailbox"("providerMessageId");

-- 7. מפתחות זרים. Restrict: אי אפשר למחוק פנייה או משתמש שיש להם היסטוריה
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_parentTicketId_fkey" FOREIGN KEY ("parentTicketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Message" ADD CONSTRAINT "Message_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Message" ADD CONSTRAINT "Message_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Draft" ADD CONSTRAINT "Draft_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Draft" ADD CONSTRAINT "Draft_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Outbox" ADD CONSTRAINT "Outbox_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
