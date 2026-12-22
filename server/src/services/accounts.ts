// שירות משותף ליצירת חשבונות צוות (מתכונים A10, A19, ובהמשך A24 ליצירת נציג על ידי מנהל)
// מקבל את Prisma מבחוץ, כדי שבדיקות יוכלו להעביר חיבור למסד הבדיקות ולא למסד הפיתוח
import { randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import type { PrismaClient } from '../../generated/prisma/client.js'

export type StaffRole = 'admin' | 'agent'
export type NewStaffAccount = { name: string; email: string; password: string; role: StaffRole }

// שגיאה עסקית של שירות החשבונות, עם קוד שהנתיב יכול לתרגם לסטטוס HTTP
export class AccountError extends Error {
  code: 'EMAIL_TAKEN' | 'CONFLICTING_ACCOUNT' | 'INVALID_INPUT'
  constructor(code: AccountError['code'], message: string) {
    super(message)
    this.code = code
  }
}

// מנרמל כתובת דוא"ל: בלי רווחים ובאותיות קטנות, כדי ש-A@x ו-a@x ייחשבו אותה כתובת
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

// יוצר משתמש וחשבון התחברות (credential) בעסקה אחת: או ששניהם נשמרים, או אף אחד.
// הסיסמה נשמרת רק כגיבוב, באותו מנגנון שבו Better Auth בודק אותה בכניסה
export async function createStaffAccount(prisma: PrismaClient, input: NewStaffAccount) {
  const email = normalizeEmail(input.email)
  const name = input.name.trim()
  if (!name || !email) throw new AccountError('INVALID_INPUT', 'חסר שם או דוא"ל')
  if (input.password.length < 8) throw new AccountError('INVALID_INPUT', 'הסיסמה קצרה מ-8 תווים')

  const passwordHash = await hashPassword(input.password)
  const userId = randomUUID()
  try {
    const [user] = await prisma.$transaction([
      prisma.user.create({
        data: { id: userId, name, email, role: input.role, emailVerified: true },
        select: { id: true, name: true, email: true, role: true },
      }),
      // לפי Better Auth: providerId=credential ו-accountId שווה למזהה המשתמש
      prisma.account.create({
        data: { id: randomUUID(), userId, accountId: userId, providerId: 'credential', password: passwordHash },
      }),
    ])
    return user
  } catch (err) {
    // P2002 = הפרת ייחודיות. כאן זה אומר שהדוא"ל כבר קיים. העסקה בוטלה, אז אין רשומה חלקית
    if ((err as { code?: string }).code === 'P2002') {
      throw new AccountError('EMAIL_TAKEN', 'כבר קיים משתמש עם הדוא"ל הזה')
    }
    throw err
  }
}

// ל-seed: יוצר את החשבון רק אם הוא חסר. חשבון תקין קיים נשאר בלי שינוי.
// חשבון סותר (תפקיד אחר או בלי סיסמה) עוצר בשגיאה, בלי לאפס סיסמה ובלי לקדם תפקיד בשקט
export async function ensureStaffAccount(prisma: PrismaClient, input: NewStaffAccount): Promise<'created' | 'unchanged'> {
  const existing = await prisma.user.findUnique({
    where: { email: normalizeEmail(input.email) },
    include: { accounts: { where: { providerId: 'credential' } } },
  })
  if (!existing) {
    await createStaffAccount(prisma, input)
    return 'created'
  }
  if (existing.role !== input.role) {
    throw new AccountError('CONFLICTING_ACCOUNT', `existing user has role ${existing.role}, expected ${input.role}`)
  }
  if (existing.accounts.length !== 1 || !existing.accounts[0].password) {
    throw new AccountError('CONFLICTING_ACCOUNT', 'existing user has no valid credential account')
  }
  return 'unchanged'
}
