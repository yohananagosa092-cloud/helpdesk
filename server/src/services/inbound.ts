// קליטת דוא"ל נכנס (מתכונים E02 ו-E07).
// השירות מקבל את Prisma מבחוץ ולא טוען env בעצמו, כדי שבדיקות יוכלו להפעיל אותו על מסד הבדיקות.
// כל הודעה נשמרת בעסקה אחת: פנייה (אם צריך), הודעה נכנסת ואירוע system ביומן.
import { z } from 'zod'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { normalizeEmail } from './accounts.js'

// הצורה של אירוע דוא"ל נכנס, כפי שמתאם קלט (InboundEmailAdapter) מעביר אותו
export const inboundEventSchema = z.object({
  provider: z.string().trim().min(1).max(50),
  messageId: z.string().trim().min(1).max(200),
  from: z.email().max(320),
  to: z.email().max(320),
  subject: z.string().trim().max(300),
  text: z.string().max(20_000),
  receivedAt: z.coerce.date(),
  inReplyTo: z.string().trim().min(1).max(200).optional(),
})
export type InboundEvent = z.infer<typeof inboundEventSchema>

// מה קרה להודעה: פנייה חדשה, הצטרפות לפנייה קיימת, פנייה המשך לפנייה סגורה, או כפילות שהתעלמנו ממנה
export type InboundResult = {
  outcome: 'created' | 'appended' | 'followup' | 'duplicate'
  ticketId: number
  messageId: number
  // נכון כשההודעה ציינה inReplyTo אבל השולח לא תואם לפונה, ולכן לא צורפה לשיחה הקיימת
  threadRejected?: boolean
}

// מתאם קלט: הופך מבנה של ספק מסוים לאירוע אחיד. כאן רק fixture (קובץ JSON); ספק חי יוסיף מתאם משלו
export interface InboundEmailAdapter {
  toEvent(raw: unknown): InboundEvent
}

// מתאם ה-fixture: קובץ JSON שכבר בנוי בצורה של האירוע. provider ברירת מחדל: fixture
export const fixtureInboundAdapter: InboundEmailAdapter = {
  toEvent(raw) {
    const obj = (raw ?? {}) as Record<string, unknown>
    return inboundEventSchema.parse({ provider: 'fixture', receivedAt: new Date(), ...obj })
  },
}

// מוצא הודעה קיימת לפי צמד ספק ומזהה (האילוץ הייחודי במסד)
async function findExisting(prisma: PrismaClient, provider: string, externalMessageId: string) {
  return prisma.message.findUnique({
    where: { provider_externalMessageId: { provider, externalMessageId } },
    select: { id: true, ticketId: true },
  })
}

// קולט הודעה אחת. בטוח להרצה חוזרת ומקבילה: האילוץ הייחודי במסד מבטיח שההודעה תישמר פעם אחת
export async function receiveInboundMessage(prisma: PrismaClient, input: InboundEvent): Promise<InboundResult> {
  const event = inboundEventSchema.parse(input)
  const from = normalizeEmail(event.from)
  const subject = event.subject || '(ללא נושא)'

  // קליטה חוזרת של אותה הודעה מחזירה את התוצאה הקודמת
  const existing = await findExisting(prisma, event.provider, event.messageId)
  if (existing) return { outcome: 'duplicate', ticketId: existing.ticketId, messageId: existing.id }

  try {
    return await prisma.$transaction(async (tx) => {
      // שרשור: רק לפי מזהה הודעה מוכר, ורק אם השולח הוא הפונה של אותה פנייה. נושא דומה לא מספיק
      let thread: { id: number; status: string; requesterEmail: string } | null = null
      let threadRejected = false
      if (event.inReplyTo) {
        const parentMessage = await tx.message.findFirst({
          where: { externalMessageId: event.inReplyTo },
          select: { ticket: { select: { id: true, status: true, requesterEmail: true } } },
        })
        if (parentMessage) {
          if (normalizeEmail(parentMessage.ticket.requesterEmail) === from) thread = parentMessage.ticket
          else threadRejected = true
        }
      }

      const messageData = {
        direction: 'inbound' as const,
        fromEmail: from,
        toEmail: normalizeEmail(event.to),
        subject,
        body: event.text,
        provider: event.provider,
        externalMessageId: event.messageId,
        inReplyTo: event.inReplyTo ?? null,
        createdAt: event.receivedAt,
      }

      // תשובה לפנייה פתוחה או מטופלת: מצטרפת להתכתבות בלי לשנות מצב
      if (thread && thread.status !== 'closed') {
        const message = await tx.message.create({ data: { ...messageData, ticketId: thread.id } })
        await tx.ticket.update({ where: { id: thread.id }, data: { updatedAt: new Date() } })
        await tx.auditEvent.create({
          data: { ticketId: thread.id, action: 'message.received', actorType: 'system', details: { messageId: message.id } },
        })
        return { outcome: 'appended' as const, ticketId: thread.id, messageId: message.id }
      }

      // אחרת: פנייה חדשה במצב open ובקטגוריית ברירת המחדל. תשובה לפנייה סגורה מקושרת לקודמת
      const parentTicketId = thread?.status === 'closed' ? thread.id : null
      const ticket = await tx.ticket.create({
        data: { subject, requesterEmail: from, status: 'open', category: 'general_question', parentTicketId },
      })
      const message = await tx.message.create({ data: { ...messageData, ticketId: ticket.id } })
      await tx.auditEvent.create({
        data: {
          ticketId: ticket.id,
          action: parentTicketId ? 'ticket.created_as_followup' : 'ticket.created_from_email',
          actorType: 'system',
          details: { messageId: message.id, parentTicketId, threadRejected },
        },
      })
      return {
        outcome: parentTicketId ? ('followup' as const) : ('created' as const),
        ticketId: ticket.id,
        messageId: message.id,
        threadRejected: threadRejected || undefined,
      }
    })
  } catch (err) {
    // קליטה מקבילה: מישהו אחר שמר את אותה הודעה רגע לפנינו. העסקה שלנו בוטלה כולה, ומחזירים את הקיימת
    if ((err as { code?: string }).code === 'P2002') {
      const winner = await findExisting(prisma, event.provider, event.messageId)
      if (winner) return { outcome: 'duplicate', ticketId: winner.ticketId, messageId: winner.id }
    }
    throw err
  }
}
