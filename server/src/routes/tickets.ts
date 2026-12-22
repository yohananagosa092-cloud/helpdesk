// נתיבי הפניות. כולם דורשים התחברות (admin ו-agent מטפלים בכל הפניות).
// פעולות כתיבה מוגנות גם ב-requireTrustedOrigin שמוגדר ב-app.ts לכל /api
import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { asyncHandler, HttpError, parse, parseId } from '../lib/http.js'
import { log } from '../lib/logger.js'
import { requireAuth } from '../middleware/auth.js'
import { AiService, searchKnowledge, type AiTicket } from '../services/ai.js'
import { approveReply, draftSchema, replySchema, saveDraft } from '../services/replies.js'
import { CATEGORIES, changeCategory, changeStatus, getDashboard, getTicket, listQuerySchema, listTickets, STATUSES } from '../services/tickets.js'

// כל נתיב כאן מקבל את בדיקת ההרשאה בעצמו, כדי שהבדיקה לא תחול על נתיבים של נתבים אחרים
export const ticketsRouter = Router()

const ai = new AiService()

// לוח בקרה: ספירות ופניות פתוחות אחרונות
ticketsRouter.get(
  '/dashboard',
  requireAuth,
  asyncHandler(async (_req, res) => {
    res.json(await getDashboard(prisma))
  }),
)

// רשימת פניות עם סינון, חיפוש, מיון ועימוד
ticketsRouter.get(
  '/tickets',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await listTickets(prisma, parse(listQuerySchema, req.query)))
  }),
)

// פרטי פנייה
ticketsRouter.get(
  '/tickets/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getTicket(prisma, parseId(req.params.id), req.staff!.id))
  }),
)

// שינוי מצב, עם הגרסה שהלקוח ראה
ticketsRouter.patch(
  '/tickets/:id/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parse(z.object({ status: z.enum(STATUSES), version: z.number().int().min(1) }).strict(), req.body)
    res.json(await changeStatus(prisma, parseId(req.params.id), body.status, body.version, req.staff!.id))
  }),
)

// שינוי קטגוריה. source מציין אם זה אישור של הצעת AI או שינוי ידני
ticketsRouter.patch(
  '/tickets/:id/category',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parse(
      z.object({ category: z.enum(CATEGORIES), version: z.number().int().min(1), source: z.enum(['manual', 'ai_suggestion']).default('manual') }).strict(),
      req.body,
    )
    res.json(await changeCategory(prisma, parseId(req.params.id), body.category, body.version, req.staff!.id, body.source))
  }),
)

// שמירת טיוטה של הנציג המחובר
ticketsRouter.put(
  '/tickets/:id/draft',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parse(draftSchema.strict(), req.body)
    res.json(await saveDraft(prisma, parseId(req.params.id), req.staff!.id, body.body, body.version))
  }),
)

// אישור תשובה: יוצר הודעה ופריט בתור. מחזיר 202 (queued), כי השליחה עצמה קורית ב-worker
ticketsRouter.post(
  '/tickets/:id/replies',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parse(replySchema.strict(), req.body)
    const result = await approveReply(prisma, parseId(req.params.id), req.staff!.id, body.clientRequestId, body.body)
    res.status(result.duplicate ? 200 : 202).json(result)
  }),
)

// טוען את הפנייה בצורה שמתאימה לשירות ה-AI
async function loadAiTicket(id: number): Promise<AiTicket> {
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    select: {
      id: true,
      subject: true,
      messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true, direction: true, body: true, createdAt: true } },
    },
  })
  if (!ticket) throw new HttpError(404, 'TICKET_NOT_FOUND', 'הפנייה לא נמצאה')
  return ticket
}

// מריץ פעולת AI, רושם לוג טכני (בלי תוכן) ומחזיר את ההצעה עם סימון mode
async function runAi<T>(action: string, ticketId: number, requestId: string, fn: () => Promise<T>) {
  const started = Date.now()
  try {
    const result = await fn()
    log({ requestId, ticketId, action: `ai.${action}`, result: 'ok', durationMs: Date.now() - started })
    return { mode: ai.mode, suggestion: result }
  } catch (err) {
    log({ requestId, ticketId, action: `ai.${action}`, result: 'error', code: (err as HttpError).code, durationMs: Date.now() - started })
    throw err
  }
}

// הצעת קטגוריה. לא משנה את הפנייה: שינוי בפועל רק דרך PATCH /category אחרי אישור נציג
ticketsRouter.post(
  '/tickets/:id/ai/classify',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id)
    const ticket = await loadAiTicket(id)
    res.json(await runAi('classify', id, res.locals.requestId, () => ai.classify(ticket)))
  }),
)

// סיכום התכתבות עם מזהי ההודעות שעליהן הוא נשען
ticketsRouter.post(
  '/tickets/:id/ai/summary',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id)
    const ticket = await loadAiTicket(id)
    res.json(await runAi('summary', id, res.locals.requestId, () => ai.summarize(ticket)))
  }),
)

// טיוטת תשובה מבוססת מאגר ידע. מחזירה הצעה בלבד: לא נשמרת ולא נשלחת
ticketsRouter.post(
  '/tickets/:id/ai/reply',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id)
    const ticket = await loadAiTicket(id)
    const knowledge = searchKnowledge(ticket)
    res.json(await runAi('reply', id, res.locals.requestId, () => ai.suggestReply(ticket, knowledge)))
  }),
)

// ליטוש טיוטה של הנציג: משפר ניסוח בלבד ומחזיר הצעה
ticketsRouter.post(
  '/tickets/:id/ai/polish',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id)
    const body = parse(z.object({ text: z.string().min(1).max(20_000) }).strict(), req.body)
    await loadAiTicket(id)
    res.json(await runAi('polish', id, res.locals.requestId, () => ai.polishDraft(body.text)))
  }),
)
