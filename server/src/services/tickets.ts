// לוגיקת הפניות (מתכונים E03-E06): רשימה, פרטים, מעברי מצב, שינוי קטגוריה ולוח בקרה.
// כל שינוי בודק את הגרסה שהלקוח ראה. אם מישהו אחר עדכן בינתיים, מחזירים 409 ולא דורסים.
import { z } from 'zod'
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import { HttpError } from '../lib/http.js'

export const STATUSES = ['open', 'resolved', 'closed'] as const
export const CATEGORIES = ['general_question', 'technical_question', 'refund_request'] as const
export type TicketStatusValue = (typeof STATUSES)[number]
export type TicketCategoryValue = (typeof CATEGORIES)[number]

// מעברי המצב המותרים. closed סופי: אין ממנו יציאה
export const ALLOWED_TRANSITIONS: Record<TicketStatusValue, TicketStatusValue[]> = {
  open: ['resolved'],
  resolved: ['open', 'closed'],
  closed: [],
}

// פרמטרים של רשימת הפניות. עימוד מוגבל ל-50 שורות לעמוד
export const listQuerySchema = z.object({
  status: z.enum(STATUSES).optional(),
  category: z.enum(CATEGORIES).optional(),
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
})
export type ListQuery = z.infer<typeof listQuerySchema>

// רשימת פניות עם סינון, חיפוש בנושא ובכתובת הפונה, ומיון מהעדכון האחרון (ואז לפי מזהה, לסדר יציב)
export async function listTickets(prisma: PrismaClient, query: ListQuery) {
  const where: Prisma.TicketWhereInput = {
    status: query.status,
    category: query.category,
    ...(query.q
      ? {
          OR: [
            { subject: { contains: query.q, mode: 'insensitive' } },
            { requesterEmail: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  }
  const [total, items] = await prisma.$transaction([
    prisma.ticket.count({ where }),
    prisma.ticket.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: { id: true, subject: true, requesterEmail: true, category: true, status: true, updatedAt: true },
    }),
  ])
  return { items, total, page: query.page, pageSize: query.pageSize }
}

// פרטי פנייה מלאים: הודעות בסדר כרונולוגי, יומן פעולות, קישורי המשך, הטיוטה של המשתמש ומצב השליחה
export async function getTicket(prisma: PrismaClient, id: number, viewerId: string) {
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      messages: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: {
          author: { select: { id: true, name: true } },
          outbox: { select: { id: true, status: true, attempts: true, sentAt: true, providerMessageId: true } },
        },
      },
      events: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: { actor: { select: { id: true, name: true } } },
      },
      parent: { select: { id: true, subject: true, status: true } },
      followUps: { select: { id: true, subject: true, status: true }, orderBy: { id: 'asc' } },
      drafts: { where: { authorId: viewerId }, select: { id: true, body: true, version: true, updatedAt: true } },
    },
  })
  if (!ticket) throw new HttpError(404, 'TICKET_NOT_FOUND', 'הפנייה לא נמצאה')
  const { drafts, ...rest } = ticket
  return { ...rest, myDraft: drafts[0] ?? null, allowedTransitions: ALLOWED_TRANSITIONS[ticket.status] }
}

// מוצא את הסיבה שעדכון מותנה בגרסה לא תפס שורה: פנייה חסרה, סגורה, או גרסה ישנה
async function explainFailedUpdate(prisma: PrismaClient, id: number): Promise<never> {
  const current = await prisma.ticket.findUnique({ where: { id }, select: { status: true, version: true } })
  if (!current) throw new HttpError(404, 'TICKET_NOT_FOUND', 'הפנייה לא נמצאה')
  if (current.status === 'closed') throw new HttpError(409, 'TICKET_CLOSED', 'הפנייה סגורה ואי אפשר לשנות אותה')
  throw new HttpError(409, 'VERSION_CONFLICT', 'הפנייה עודכנה בינתיים על ידי מישהו אחר. רעננו ונסו שוב', {
    currentVersion: current.version,
  })
}

// שינוי מצב: בודק שהמעבר מותר, מעדכן רק אם הגרסה תואמת, מגדיל גרסה ורושם אירוע, הכול בעסקה אחת
export async function changeStatus(prisma: PrismaClient, id: number, to: TicketStatusValue, version: number, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.ticket.findUnique({ where: { id }, select: { status: true, version: true } })
    if (!current) throw new HttpError(404, 'TICKET_NOT_FOUND', 'הפנייה לא נמצאה')
    if (current.status === 'closed') throw new HttpError(409, 'TICKET_CLOSED', 'הפנייה סגורה ואי אפשר לשנות אותה')
    if (!ALLOWED_TRANSITIONS[current.status].includes(to)) {
      throw new HttpError(409, 'INVALID_TRANSITION', `אי אפשר לעבור מ-${current.status} ל-${to}`)
    }
    // עדכון מותנה: רק אם המצב והגרסה עדיין כמו שהלקוח ראה. שתי בקשות מתחרות: רק אחת תצליח
    const updated = await tx.ticket.updateMany({
      where: { id, version, status: current.status },
      data: { status: to, version: { increment: 1 } },
    })
    if (updated.count !== 1) await explainFailedUpdate(tx as unknown as PrismaClient, id)
    await tx.auditEvent.create({
      data: { ticketId: id, action: 'ticket.status_changed', actorType: 'staff', actorUserId: actorId, details: { from: current.status, to } },
    })
    return tx.ticket.findUniqueOrThrow({ where: { id }, select: { id: true, status: true, category: true, version: true, updatedAt: true } })
  })
}

// שינוי קטגוריה (אחרי אישור נציג, למשל להצעת AI). אותה הגנת גרסה, ונרשם אירוע עם המקור
export async function changeCategory(
  prisma: PrismaClient,
  id: number,
  to: TicketCategoryValue,
  version: number,
  actorId: string,
  source: 'manual' | 'ai_suggestion',
) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.ticket.findUnique({ where: { id }, select: { status: true, category: true } })
    if (!current) throw new HttpError(404, 'TICKET_NOT_FOUND', 'הפנייה לא נמצאה')
    if (current.status === 'closed') throw new HttpError(409, 'TICKET_CLOSED', 'הפנייה סגורה ואי אפשר לשנות אותה')
    const updated = await tx.ticket.updateMany({
      where: { id, version, status: { not: 'closed' } },
      data: { category: to, version: { increment: 1 } },
    })
    if (updated.count !== 1) await explainFailedUpdate(tx as unknown as PrismaClient, id)
    await tx.auditEvent.create({
      data: {
        ticketId: id,
        action: 'ticket.category_changed',
        actorType: 'staff',
        actorUserId: actorId,
        details: { from: current.category, to, source },
      },
    })
    return tx.ticket.findUniqueOrThrow({ where: { id }, select: { id: true, status: true, category: true, version: true, updatedAt: true } })
  })
}

// לוח בקרה: ספירות מתוך המסד לפי מצב ולפי קטגוריה, ופניות פתוחות שעודכנו לאחרונה
export async function getDashboard(prisma: PrismaClient) {
  const [byStatusRows, byCategoryRows, recentOpen, total] = await prisma.$transaction([
    prisma.ticket.groupBy({ by: ['status'], _count: { _all: true }, orderBy: { status: 'asc' } }),
    prisma.ticket.groupBy({ by: ['category'], _count: { _all: true }, orderBy: { category: 'asc' } }),
    prisma.ticket.findMany({
      where: { status: 'open' },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: 5,
      select: { id: true, subject: true, requesterEmail: true, category: true, updatedAt: true },
    }),
    prisma.ticket.count(),
  ])
  // משלימים אפסים, כדי שכל מצב וכל קטגוריה יופיעו גם כשאין פניות
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<TicketStatusValue, number>
  for (const r of byStatusRows) byStatus[r.status] = (r._count as { _all: number })._all
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<TicketCategoryValue, number>
  for (const r of byCategoryRows) byCategory[r.category] = (r._count as { _all: number })._all
  return { total, byStatus, byCategory, recentOpen, generatedAt: new Date().toISOString() }
}
