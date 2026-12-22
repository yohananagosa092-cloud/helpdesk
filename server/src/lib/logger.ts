// לוג טכני (מתכון E13). נפרד מיומן הפעולות העסקי (AuditEvent).
// כל שורה היא JSON עם מזהה בקשה, פעולה, משך ותוצאה. לעולם לא כותבים כאן גוף הודעה,
// סיסמה, עוגייה, token או מפתח. השדות מגיעים מרשימה סגורה, כדי שסוד לא ייכנס בטעות
import { randomUUID } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'

// השדות היחידים שמותר לכתוב ללוג
type LogFields = {
  requestId?: string
  ticketId?: number
  outboxId?: number
  action: string
  result: 'ok' | 'rejected' | 'error' | 'info'
  durationMs?: number
  status?: number
  code?: string
}

// כותב שורת לוג אחת. בזמן בדיקות אפשר להשתיק עם LOG_LEVEL=silent
export function log(fields: LogFields) {
  if (process.env.LOG_LEVEL === 'silent') return
  const line = JSON.stringify({ time: new Date().toISOString(), ...fields })
  if (fields.result === 'error') console.error(line)
  else console.log(line)
}

// מוסיף לכל בקשה מזהה, מחזיר אותו בכותרת X-Request-Id, ורושם בסוף הבקשה סטטוס ומשך.
// רושמים את נתיב ה-route (למשל /api/tickets/:id) ולא את הכתובת המלאה, כדי לא לרשום פרמטרי חיפוש
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const requestId = randomUUID()
  const started = Date.now()
  res.locals.requestId = requestId
  res.setHeader('X-Request-Id', requestId)
  res.on('finish', () => {
    const route = (req.route?.path as string | undefined) ?? req.path.split('/').slice(0, 3).join('/')
    const ticketId = Number(req.params?.id)
    log({
      requestId,
      action: `${req.method} ${req.baseUrl ?? ''}${route}`,
      ticketId: req.baseUrl?.includes('tickets') && Number.isInteger(ticketId) ? ticketId : undefined,
      status: res.statusCode,
      durationMs: Date.now() - started,
      result: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'rejected' : 'ok',
    })
  })
  next()
}
