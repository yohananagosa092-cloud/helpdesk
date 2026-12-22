// עיבוד תור השליחה על ידי ה-worker (מתכון E08a).
// כללים: sent נקבע רק אחרי אישור הספק; כשל ודאי מנוסה שוב עד MAX_ATTEMPTS ואז failed;
// תוצאה לא ידועה, או פריט שה-worker קרס באמצעו, עוברים ל-unknown ולא נשלחים שוב אוטומטית.
import type { PrismaClient } from '../../generated/prisma/client.js'
import { log } from '../lib/logger.js'
import { MailOutcomeUnknown, MailSendFailed, type OutboundEmailAdapter } from './mail.js'

export const MAX_ATTEMPTS = 3
export const LEASE_MS = 30_000

type ClaimedRow = { id: number; messageId: number; attempts: number }

// מסמן כ-unknown פריטים שהיו "בטיפול" וה-lease שלהם פג (כלומר ה-worker הקודם קרס באמצע)
export async function recoverExpiredLeases(prisma: PrismaClient): Promise<number> {
  const stuck = await prisma.outbox.findMany({
    where: { status: 'processing', leaseUntil: { lt: new Date() } },
    select: { id: true, message: { select: { ticketId: true } } },
  })
  for (const item of stuck) {
    await prisma.$transaction([
      prisma.outbox.update({
        where: { id: item.id },
        data: { status: 'unknown', leaseUntil: null, lastError: 'worker stopped while sending; delivery not confirmed' },
      }),
      prisma.auditEvent.create({
        data: { ticketId: item.message.ticketId, action: 'reply.outcome_unknown', actorType: 'system', details: { outboxId: item.id, reason: 'lease_expired' } },
      }),
    ])
    log({ action: 'outbox.recover', outboxId: item.id, result: 'info', code: 'LEASE_EXPIRED_TO_UNKNOWN' })
  }
  return stuck.length
}

// תופס פריט ממתין אחד באופן אטומי. SKIP LOCKED מבטיח ששני workers לא יתפסו את אותו פריט
async function claimNext(prisma: PrismaClient): Promise<ClaimedRow | null> {
  const rows = await prisma.$queryRaw<ClaimedRow[]>`
    UPDATE "Outbox"
    SET "status" = 'processing', "attempts" = "attempts" + 1,
        "leaseUntil" = NOW() + (${LEASE_MS} * INTERVAL '1 millisecond'), "updatedAt" = NOW()
    WHERE "id" = (
      SELECT "id" FROM "Outbox"
      WHERE "status" = 'pending'
      ORDER BY "id"
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING "id", "messageId", "attempts"`
  return rows[0] ?? null
}

// מעבד פריט אחד מהתור. מחזיר את מזהה הפריט, או null אם התור ריק
export async function processNext(prisma: PrismaClient, adapter: OutboundEmailAdapter): Promise<number | null> {
  const claimed = await claimNext(prisma)
  if (!claimed) return null
  const started = Date.now()
  const message = await prisma.message.findUniqueOrThrow({ where: { id: claimed.messageId } })

  try {
    const { providerMessageId } = await adapter.send({
      outboxId: claimed.id,
      to: message.toEmail,
      from: message.fromEmail,
      subject: message.subject,
      body: message.body,
      inReplyTo: message.inReplyTo,
    })
    // הספק אישר: עכשיו, ורק עכשיו, sent. שומרים את מזהה הספק בהודעה כדי שתשובה עתידית תשורשר
    await prisma.$transaction([
      prisma.outbox.update({
        where: { id: claimed.id },
        data: { status: 'sent', providerMessageId, sentAt: new Date(), leaseUntil: null, lastError: null },
      }),
      prisma.message.update({ where: { id: message.id }, data: { provider: adapter.name, externalMessageId: providerMessageId } }),
      prisma.auditEvent.create({
        data: { ticketId: message.ticketId, action: 'reply.sent', actorType: 'system', details: { outboxId: claimed.id, provider: adapter.name } },
      }),
    ])
    log({ action: 'outbox.send', outboxId: claimed.id, ticketId: message.ticketId, result: 'ok', durationMs: Date.now() - started })
  } catch (err) {
    const unknown = err instanceof MailOutcomeUnknown || !(err instanceof MailSendFailed)
    // כשל ודאי: חוזר לתור עד MAX_ATTEMPTS. תוצאה לא ידועה: unknown, בלי ניסיון חוזר אוטומטי
    const status = unknown ? 'unknown' : claimed.attempts >= MAX_ATTEMPTS ? 'failed' : 'pending'
    await prisma.$transaction([
      prisma.outbox.update({
        where: { id: claimed.id },
        data: { status, leaseUntil: null, lastError: unknown ? 'delivery outcome unknown' : 'provider rejected the message' },
      }),
      ...(status === 'pending'
        ? []
        : [
            prisma.auditEvent.create({
              data: {
                ticketId: message.ticketId,
                action: status === 'failed' ? 'reply.failed' : 'reply.outcome_unknown',
                actorType: 'system',
                details: { outboxId: claimed.id, attempts: claimed.attempts },
              },
            }),
          ]),
    ])
    log({ action: 'outbox.send', outboxId: claimed.id, ticketId: message.ticketId, result: 'error', code: status.toUpperCase(), durationMs: Date.now() - started })
  }
  return claimed.id
}

// מנהל מחזיר פריט שנכשל או שתוצאתו לא ידועה לתור, אחרי שבדק ידנית שלא נמסר.
// ספק ה-mock הוא idempotent לפי outboxId, ולכן גם החזרה כזאת לא תיצור תוצאה שנייה
export async function requeueOutboxItem(prisma: PrismaClient, outboxId: number, adminId: string) {
  return prisma.$transaction(async (tx) => {
    const item = await tx.outbox.findUnique({ where: { id: outboxId }, include: { message: { select: { ticketId: true } } } })
    if (!item) return null
    if (item.status !== 'failed' && item.status !== 'unknown') return { conflict: true as const, status: item.status }
    await tx.outbox.update({ where: { id: outboxId }, data: { status: 'pending', attempts: 0, lastError: null } })
    await tx.auditEvent.create({
      data: { ticketId: item.message.ticketId, action: 'reply.requeued', actorType: 'staff', actorUserId: adminId, details: { outboxId, previous: item.status } },
    })
    return { conflict: false as const, status: 'pending' as const }
  })
}
