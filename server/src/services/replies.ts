// טיוטות ואישור תשובה (מתכון E08).
// טיוטה לבדה לא שולחת כלום. אישור יוצר הודעה יוצאת ופריט בתור בעסקה אחת, ומחזיר queued ולא sent.
import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { HttpError, isUniqueViolation } from '../lib/http.js'

// כתובת התמיכה שממנה יוצאות תשובות. ציבורית, לא סוד
export const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL ?? 'support@helpdesk.local'
// ספק הדואר היוצא. ברירת המחדל בקוד היא mock גם בלי משתנה סביבה
export const MAIL_MODE = process.env.MAIL_MODE ?? 'mock'

export const draftSchema = z.object({
  body: z.string().max(20_000),
  // הגרסה של הטיוטה שהלקוח ערך. בלי גרסה = טיוטה חדשה
  version: z.number().int().min(1).optional(),
})

export const replySchema = z.object({
  // מזהה פעולה שהלקוח יוצר פעם אחת לכל תשובה. ניסיון חוזר או לחיצה כפולה שולחים את אותו מזהה
  clientRequestId: z.uuid(),
  body: z.string().trim().min(1, 'התשובה ריקה').max(20_000),
})

// שומר או מעדכן את הטיוטה של הנציג לפנייה. עדכון בגרסה ישנה נדחה ב-409
export async function saveDraft(prisma: PrismaClient, ticketId: number, authorId: string, body: string, version?: number) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, select: { status: true } })
  if (!ticket) throw new HttpError(404, 'TICKET_NOT_FOUND', 'הפנייה לא נמצאה')
  if (ticket.status === 'closed') throw new HttpError(409, 'TICKET_CLOSED', 'הפנייה סגורה ואי אפשר לכתוב לה טיוטה')

  const existing = await prisma.draft.findUnique({ where: { ticketId_authorId: { ticketId, authorId } } })
  if (!existing) {
    try {
      return await prisma.draft.create({ data: { ticketId, authorId, body }, select: { id: true, body: true, version: true, updatedAt: true } })
    } catch (err) {
      if (isUniqueViolation(err)) throw new HttpError(409, 'DRAFT_CONFLICT', 'הטיוטה נשמרה במקביל. רעננו ונסו שוב')
      throw err
    }
  }
  if (version !== existing.version) {
    throw new HttpError(409, 'DRAFT_CONFLICT', 'הטיוטה השתנתה בחלון אחר. רעננו ונסו שוב', { currentVersion: existing.version })
  }
  const updated = await prisma.draft.updateMany({
    where: { id: existing.id, version },
    data: { body, version: { increment: 1 } },
  })
  if (updated.count !== 1) throw new HttpError(409, 'DRAFT_CONFLICT', 'הטיוטה השתנתה בחלון אחר. רעננו ונסו שוב')
  return prisma.draft.findUniqueOrThrow({ where: { id: existing.id }, select: { id: true, body: true, version: true, updatedAt: true } })
}

// גיבוב של תוכן הבקשה, כדי לזהות "אותו מזהה פעולה עם תוכן אחר"
function hashRequest(ticketId: number, body: string): string {
  return createHash('sha256').update(`${ticketId}\n${body}`).digest('hex')
}

// מחזיר את התוצאה של פריט שכבר קיים בתור (לניסיון חוזר עם אותו מזהה)
async function existingReply(prisma: PrismaClient, clientRequestId: string, ticketId: number, requestHash: string) {
  const item = await prisma.outbox.findUnique({
    where: { clientRequestId },
    include: { message: { select: { id: true, ticketId: true } } },
  })
  if (!item) return null
  if (item.message.ticketId !== ticketId || item.requestHash !== requestHash) {
    throw new HttpError(409, 'IDEMPOTENCY_KEY_REUSED', 'מזהה הפעולה כבר שימש לתשובה עם תוכן אחר')
  }
  return { messageId: item.message.id, outboxId: item.id, status: item.status, duplicate: true }
}

// אישור תשובה: הנמען נקבע בשרת לפי הפנייה. הודעה + פריט בתור + אירוע, בעסקה אחת
export async function approveReply(prisma: PrismaClient, ticketId: number, authorId: string, clientRequestId: string, body: string) {
  const requestHash = hashRequest(ticketId, body)
  const previous = await existingReply(prisma, clientRequestId, ticketId, requestHash)
  if (previous) return previous

  try {
    return await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({ where: { id: ticketId }, select: { subject: true, requesterEmail: true, status: true } })
      if (!ticket) throw new HttpError(404, 'TICKET_NOT_FOUND', 'הפנייה לא נמצאה')
      if (ticket.status === 'closed') throw new HttpError(409, 'TICKET_CLOSED', 'הפנייה סגורה ואי אפשר לשלוח בה תשובה')
      // משרשרים לתשובה האחרונה של הפונה (המזהה החיצוני שלה), כדי שהתשובה תשתייך לאותה שיחה אצלו
      const lastInbound = await tx.message.findFirst({
        where: { ticketId, direction: 'inbound' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { externalMessageId: true },
      })
      const message = await tx.message.create({
        data: {
          ticketId,
          direction: 'outbound',
          fromEmail: SUPPORT_EMAIL,
          toEmail: ticket.requesterEmail,
          subject: ticket.subject.startsWith('Re:') ? ticket.subject : `Re: ${ticket.subject}`,
          body,
          provider: MAIL_MODE,
          externalMessageId: null,
          inReplyTo: lastInbound?.externalMessageId ?? null,
          authorId,
        },
      })
      const outbox = await tx.outbox.create({ data: { messageId: message.id, clientRequestId, requestHash } })
      await tx.ticket.update({ where: { id: ticketId }, data: { updatedAt: new Date() } })
      await tx.auditEvent.create({
        data: { ticketId, action: 'reply.queued', actorType: 'staff', actorUserId: authorId, details: { messageId: message.id, outboxId: outbox.id } },
      })
      // התשובה אושרה ונמצאת בתור, ולכן הטיוטה של הנציג נמחקת באותה עסקה
      await tx.draft.deleteMany({ where: { ticketId, authorId } })
      return { messageId: message.id, outboxId: outbox.id, status: outbox.status, duplicate: false }
    })
  } catch (err) {
    // שתי לחיצות במקביל: השנייה נתקלת באילוץ הייחודי ומחזירה את הפריט של הראשונה
    if (isUniqueViolation(err)) {
      const winner = await existingReply(prisma, clientRequestId, ticketId, requestHash)
      if (winner) return winner
    }
    throw err
  }
}
