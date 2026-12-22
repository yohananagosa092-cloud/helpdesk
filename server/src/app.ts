import express from 'express'
import cors from 'cors'
import { toNodeHandler } from 'better-auth/node'
import { prisma } from './db.js'
import { auth, CLIENT_ORIGIN } from './auth.js'
import { requireAuth, requireTrustedOrigin } from './middleware/auth.js'
import { HttpError } from './lib/http.js'
import { log, requestLogger } from './lib/logger.js'
import { ticketsRouter } from './routes/tickets.js'
import { adminRouter } from './routes/admin.js'

// יוצר את אפליקציית Express עם כל הנתיבים. מופרד מ-index.ts כדי שיהיה קל לבדוק אותו
export function createApp() {
  const app = express()
  // לא מפרסמים שזה Express
  app.disable('x-powered-by')
  // מזהה בקשה ולוג טכני לכל בקשה
  app.use(requestLogger)

  // מאפשר קריאות רק מכתובת הלקוח, כולל עוגיות (credentials) כדי שההתחברות תישלח
  app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }))

  // כל פעולת כתיבה ב-API חייבת להגיע מכתובת הלקוח שלנו, כולל כניסה ויציאה.
  // בא לפני Better Auth, כדי שההגנה לא תלויה רק בהגדרות שלו (הוא מכבה את הבדיקה שלו כש-NODE_ENV=test)
  app.use('/api', requireTrustedOrigin)

  // נתיבי ההזדהות של Better Auth (כניסה, יציאה, session). חייבים לבוא לפני express.json
  app.all('/api/auth/{*any}', toNodeHandler(auth))

  // מאפשר לקרוא גוף בקשה בפורמט JSON, עם מגבלת גודל
  app.use(express.json({ limit: '100kb' }))

  // נתיב פשוט שהלקוח קורא אליו במסך הפתיחה, כדי לבדוק שהלקוח מדבר עם השרת
  app.get('/api/hello', (_req, res) => {
    res.json({ message: 'שלום מהשרת! החיבור בין הלקוח לשרת עובד.', time: new Date().toISOString() })
  })

  // בדיקת תקינות: מחזיר שהשרת חי וכמה זמן הוא פועל
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) })
  })

  // בדיקת מסד הנתונים דרך Prisma. מוגנת, כי היא מציגה נתוני פנייה
  app.get('/api/db-status', requireAuth, async (_req, res) => {
    try {
      const ticketCount = await prisma.ticket.count()
      const latestTicket = await prisma.ticket.findFirst({ orderBy: { id: 'desc' } })
      res.json({ database: 'connected', ticketCount, latestTicket })
    } catch (err) {
      // לא שולחים ללקוח את פרטי השגיאה המלאים, רק מדפיסים אותם בשרת
      console.error('DB status check failed:', err)
      res.status(503).json({ database: 'unavailable' })
    }
  })

  // מחזיר את המשתמש המחובר והתפקיד שלו, כפי שהם שמורים במסד
  app.get('/api/me', requireAuth, (req, res) => {
    res.json({ user: req.staff })
  })

  // פניות, לוח בקרה, טיוטות, תשובות ו-AI (צוות), ואז ניהול משתמשים ותור שליחה (מנהל בלבד)
  app.use('/api', ticketsRouter)
  app.use('/api', adminRouter)

  // נתיב API שלא קיים: מחזיר 404 בפורמט JSON
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'הנתיב לא קיים' })
  })

  // טיפול בשגיאות: שגיאה עסקית מוחזרת עם הקוד שלה. שגיאה לא צפויה מחזירה 500 כללי עם מזהה תקלה,
  // כדי שהנציג יוכל לדווח עליה, בלי לחשוף פרטים פנימיים
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const requestId = res.locals.requestId as string | undefined
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.code, message: err.message, details: err.details, requestId })
    }
    // גוף JSON שבור או גדול מדי
    const type = (err as { type?: string }).type
    if (type === 'entity.parse.failed') return res.status(400).json({ error: 'INVALID_JSON', message: 'גוף הבקשה אינו JSON תקין', requestId })
    if (type === 'entity.too.large') return res.status(413).json({ error: 'PAYLOAD_TOO_LARGE', message: 'הבקשה גדולה מדי', requestId })
    log({ requestId, action: 'unhandled_error', result: 'error', code: (err as { code?: string }).code ?? (err as Error)?.name })
    res.status(500).json({ error: 'INTERNAL', message: 'שגיאה בשרת. מזהה תקלה: ' + requestId, requestId })
  })

  return app
}
