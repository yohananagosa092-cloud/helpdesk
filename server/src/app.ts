import express from 'express'
import cors from 'cors'
import { prisma } from './db.js'

// יוצר את אפליקציית Express עם כל הנתיבים. מופרד מ-index.ts כדי שיהיה קל לבדוק אותו
export function createApp() {
  const app = express()

  // מאפשר קריאות רק מכתובת הלקוח (Vite בפיתוח)
  app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173' }))
  // מאפשר לקרוא גוף בקשה בפורמט JSON
  app.use(express.json())

  // נתיב פשוט שהלקוח קורא אליו במסך הפתיחה, כדי לבדוק שהלקוח מדבר עם השרת
  app.get('/api/hello', (_req, res) => {
    res.json({ message: 'שלום מהשרת! החיבור בין הלקוח לשרת עובד.', time: new Date().toISOString() })
  })

  // בדיקת תקינות: מחזיר שהשרת חי וכמה זמן הוא פועל
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) })
  })

  // בדיקת מסד הנתונים דרך Prisma: כמה פניות יש והפנייה האחרונה שנשמרה
  app.get('/api/db-status', async (_req, res) => {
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

  return app
}
