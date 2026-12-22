// יצירת משתמשי ההתחלה: מנהל ראשון ונציג לבדיקה. הפרטים מגיעים מקובץ .env המקומי
// הרצה: cd server && npm run seed
// הרצה חוזרת בטוחה: משתמש שכבר קיים לא נוצר שוב, והסיסמה והתפקיד שלו לא משתנים
import { randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { prisma } from './db.js'

type SeedUser = { label: string; name: string; email: string; password: string; role: 'admin' | 'agent' }

// קורא משתנה סביבה חובה. אם חסר, עוצר עם הודעה ברורה
function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is missing in .env (see .env.example)`)
  return value
}

// בונה את פרטי המשתמש מתוך .env ובודק שהסיסמה ארוכה מספיק
function readUser(label: string, prefix: string, role: 'admin' | 'agent'): SeedUser {
  const password = required(`${prefix}_PASSWORD`)
  if (password.length < 8) throw new Error(`${prefix}_PASSWORD must be at least 8 characters`)
  return {
    label,
    role,
    password,
    name: required(`${prefix}_NAME`),
    email: required(`${prefix}_EMAIL`).toLowerCase(),
  }
}

// יוצר משתמש וחשבון התחברות יחד, בעסקה אחת. אם המשתמש כבר קיים, לא נוגע בו
export async function ensureStaffUser(u: SeedUser): Promise<'created' | 'exists'> {
  const existing = await prisma.user.findUnique({ where: { email: u.email } })
  if (existing) return 'exists'

  // הסיסמה נשמרת רק כגיבוב, באותו מנגנון שבו Better Auth בודק אותה בכניסה
  const passwordHash = await hashPassword(u.password)
  const userId = randomUUID()
  await prisma.$transaction([
    prisma.user.create({ data: { id: userId, name: u.name, email: u.email, role: u.role, emailVerified: true } }),
    // חשבון מסוג credential (דוא"ל וסיסמה). לפי Better Auth, accountId שווה למזהה המשתמש
    prisma.account.create({
      data: { id: randomUUID(), userId, accountId: userId, providerId: 'credential', password: passwordHash },
    }),
  ])
  return 'created'
}

// מריץ את ה-seed על שני משתמשי ההתחלה ומדפיס מה קרה, בלי להדפיס סיסמאות
async function main() {
  const users = [readUser('admin', 'SEED_ADMIN', 'admin'), readUser('agent', 'SEED_AGENT', 'agent')]
  for (const u of users) {
    const result = await ensureStaffUser(u)
    console.log(`${u.label} (${u.email}): ${result === 'created' ? 'created' : 'already exists, unchanged'}`)
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
