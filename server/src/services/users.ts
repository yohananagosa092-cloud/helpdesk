// ניהול משתמשים למנהל (מתכונים A24, A25): רשימה, עדכון ומחיקה מבוקרת.
// יצירה עוברת דרך services/accounts.ts (משתמש + חשבון התחברות בעסקה אחת).
import { z } from 'zod'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { HttpError, isUniqueViolation } from '../lib/http.js'
import { normalizeEmail } from './accounts.js'

// טופס יצירת נציג. strict: שדה שלא ברשימה (למשל role) גורם ל-400, כדי שלא ייכנס בטעות
export const createUserSchema = z
  .object({
    name: z.string().trim().min(1, 'חסר שם').max(100),
    email: z.email('כתובת דוא"ל לא תקינה').max(320),
    password: z.string().min(8, 'סיסמה של 8 תווים לפחות').max(128),
  })
  .strict()

// עדכון: רק שם ודוא"ל. התפקיד לא משתנה דרך הטופס
export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    email: z.email().max(320).optional(),
  })
  .strict()
  .refine((v) => v.name !== undefined || v.email !== undefined, 'אין מה לעדכן')

export const listUsersQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
})

const PUBLIC_FIELDS = { id: true, name: true, email: true, role: true, createdAt: true } as const

// רשימת משתמשים עם עימוד. מחזירה רק שדות ציבוריים, בלי hash, tokens או sessions
export async function listUsers(prisma: PrismaClient, page: number, pageSize: number) {
  const [total, users] = await prisma.$transaction([
    prisma.user.count(),
    prisma.user.findMany({ select: PUBLIC_FIELDS, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
  ])
  return { users, total, page, pageSize }
}

// עדכון שם ודוא"ל. שינוי דוא"ל מאפס את emailVerified (אין בקורס זרימת אימות דוא"ל)
export async function updateUser(prisma: PrismaClient, id: string, input: z.infer<typeof updateUserSchema>) {
  const exists = await prisma.user.findUnique({ where: { id }, select: { email: true } })
  if (!exists) throw new HttpError(404, 'USER_NOT_FOUND', 'המשתמש לא נמצא')
  const email = input.email === undefined ? undefined : normalizeEmail(input.email)
  try {
    return await prisma.user.update({
      where: { id },
      data: {
        name: input.name,
        ...(email !== undefined && email !== exists.email ? { email, emailVerified: false } : {}),
      },
      select: PUBLIC_FIELDS,
    })
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, 'EMAIL_TAKEN', 'כבר קיים משתמש עם הדוא"ל הזה')
    throw err
  }
}

// מחיקה מבוקרת. חסום: מחיקה עצמית, מחיקת המנהל האחרון, ומשתמש שיש לו היסטוריה בפניות (409 עם הסבר).
// המחיקה מוחקת גם את ה-sessions והחשבונות שלו (Cascade), ולכן ההתחברות שלו מתבטלת מיד
export async function deleteUser(prisma: PrismaClient, id: string, actorId: string) {
  if (id === actorId) throw new HttpError(409, 'CANNOT_DELETE_SELF', 'אי אפשר למחוק את החשבון שלך')
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id },
      select: { role: true, _count: { select: { messages: true, auditEvents: true, drafts: true } } },
    })
    if (!user) throw new HttpError(404, 'USER_NOT_FOUND', 'המשתמש לא נמצא')
    if (user.role === 'admin') {
      // נועלים את שורות המנהלים, כדי ששתי מחיקות מקבילות לא ימחקו יחד את שני המנהלים האחרונים
      const admins = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "User" WHERE "role" = 'admin' FOR UPDATE`
      if (admins.length <= 1) throw new HttpError(409, 'LAST_ADMIN', 'אי אפשר למחוק את המנהל האחרון')
    }
    const history = user._count.messages + user._count.auditEvents + user._count.drafts
    if (history > 0) {
      throw new HttpError(409, 'USER_HAS_HISTORY', 'למשתמש יש היסטוריית טיפול בפניות. כדי לשמור את ההיסטוריה, אי אפשר למחוק אותו', user._count)
    }
    await tx.session.deleteMany({ where: { userId: id } })
    await tx.user.delete({ where: { id } })
    return { deleted: true }
  })
}
