import type { NextFunction, Request, Response } from 'express'
import { fromNodeHeaders } from 'better-auth/node'
import { auth, CLIENT_ORIGIN } from '../auth.js'
import { prisma } from '../db.js'

// המשתמש המחובר, כפי שהשרת שמר אותו בבקשה אחרי בדיקת ה-session
export type StaffUser = { id: string; name: string; email: string; role: 'admin' | 'agent' }

// מוסיף לבקשה של Express את המשתמש המחובר
declare global {
  namespace Express {
    interface Request {
      staff?: StaffUser
    }
  }
}

// שיטות שלא משנות נתונים. כל השאר נחשבות פעולות כתיבה
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

// הגנת Origin/CSRF: פעולת כתיבה מתקבלת רק אם הגיעה מכתובת הלקוח שלנו
export function requireTrustedOrigin(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next()
  if (req.get('origin') !== CLIENT_ORIGIN) {
    return res.status(403).json({ error: 'FORBIDDEN_ORIGIN', message: 'הבקשה לא הגיעה מכתובת מורשית' })
  }
  next()
}

// דורש התחברות: בודק את העוגייה מול טבלת Session במסד. בלי התחברות תקפה מחזיר 401
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
    if (!result) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'צריך להתחבר' })
    }
    // טוענים את המשתמש מחדש מהמסד לפי המזהה המאומת, כדי שהתפקיד יהיה תמיד העדכני (מתכון A22)
    const user = await prisma.user.findUnique({
      where: { id: result.user.id },
      select: { id: true, name: true, email: true, role: true },
    })
    if (!user) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'צריך להתחבר' })
    }
    req.staff = user
    next()
  } catch (err) {
    next(err)
  }
}

// דורש תפקיד מנהל. משתמש מחובר שאינו מנהל מקבל 403. להפעיל אחרי requireAuth
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.staff) {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'צריך להתחבר' })
  }
  if (req.staff.role !== 'admin') {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'הפעולה מותרת למנהל בלבד' })
  }
  next()
}
