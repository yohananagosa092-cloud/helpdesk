import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { prisma } from './db.js'

// כתובת הלקוח (Vite). רק ממנה מותר לבצע פעולות כתיבה
export const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173'

// בודק שהסוד של Better Auth מוגדר, כדי לא לרוץ בטעות עם סוד ריק
const secret = process.env.BETTER_AUTH_SECRET
if (!secret || secret.length < 32) {
  throw new Error('BETTER_AUTH_SECRET is missing or shorter than 32 characters. See .env.example.')
}

// הגדרות ההזדהות של המערכת (Better Auth)
export const auth = betterAuth({
  // הכתובת הציבורית של נתיבי ההזדהות. הלקוח פונה אליהם דרך ה-proxy של Vite
  baseURL: process.env.BETTER_AUTH_URL ?? CLIENT_ORIGIN,
  secret,
  // כל המשתמשים, ההתחברויות והחשבונות נשמרים ב-PostgreSQL דרך Prisma
  database: prismaAdapter(prisma, { provider: 'postgresql', transaction: true }),
  // כניסה בדוא"ל וסיסמה בלבד. הרשמה ציבורית חסומה בשרת: משתמשים נוצרים רק ב-seed או על ידי מנהל
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
  },
  session: {
    // database sessions: כל בקשה נבדקת מול טבלת Session, ולכן יציאה או מחיקה מבטלות את הגישה מיד
    cookieCache: { enabled: false },
  },
  user: {
    additionalFields: {
      // התפקיד מוחזר עם המשתמש, אבל input: false מונע מהלקוח לשלוח אותו
      role: { type: 'string', required: false, defaultValue: 'agent', input: false },
    },
  },
  // Better Auth דוחה בקשות כתיבה מכתובת שאינה ברשימה (הגנת Origin/CSRF)
  trustedOrigins: [CLIENT_ORIGIN],
  // Better Auth מכבה את בדיקת ה-Origin שלו כש-NODE_ENV=test. מבקשים במפורש שלא יכבה,
  // כדי שהבדיקות יבדקו את אותה הגנה שרצה בפיתוח ובפרודקשן
  advanced: { disableOriginCheck: false },
})
