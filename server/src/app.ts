import express from 'express'
import cors from 'cors'
import { toNodeHandler } from 'better-auth/node'
import { prisma } from './db.js'
import { auth, CLIENT_ORIGIN } from './auth.js'
import { requireAdmin, requireAuth, requireTrustedOrigin } from './middleware/auth.js'

// יוצר את אפליקציית Express עם כל הנתיבים. מופרד מ-index.ts כדי שיהיה קל לבדוק אותו
export function createApp() {
  const app = express()

  // מאפשר קריאות רק מכתובת הלקוח, כולל עוגיות (credentials) כדי שההתחברות תישלח
  app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }))

  // נתיבי ההזדהות של Better Auth (כניסה, יציאה, session). חייבים לבוא לפני express.json
  app.all('/api/auth/{*any}', toNodeHandler(auth))

  // מאפשר לקרוא גוף בקשה בפורמט JSON, עם מגבלת גודל
  app.use(express.json({ limit: '100kb' }))
  // כל פעולת כתיבה ב-API חייבת להגיע מכתובת הלקוח שלנו
  app.use('/api', requireTrustedOrigin)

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

  // רשימת משתמשי הצוות, למנהל בלבד (נציג מקבל 403, בלי התחברות 401)
  app.get('/api/users', requireAuth, requireAdmin, async (_req, res, next) => {
    try {
      const users = await prisma.user.findMany({
        select: { id: true, name: true, email: true, role: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      })
      res.json({ users })
    } catch (err) {
      next(err)
    }
  })

  // נתיב API שלא קיים: מחזיר 404 בפורמט JSON
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND' })
  })

  // טיפול בשגיאה לא צפויה: מדפיס בשרת ומחזיר ללקוח הודעה כללית בלי פרטים פנימיים
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled error:', err)
    res.status(500).json({ error: 'INTERNAL', message: 'שגיאה בשרת' })
  })

  return app
}
