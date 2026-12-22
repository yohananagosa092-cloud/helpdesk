// יצירת משתמשי ההתחלה מתוך .env המקומי (מתכונים A10 ו-A19)
//   npm run seed:admin   -> מנהל ראשון (SEED_ADMIN_*)
//   npm run seed:agent   -> נציג לבדיקה ולהדגמה (SEED_AGENT_*)
// הרצה חוזרת בטוחה: חשבון קיים ותקין לא משתנה; חשבון סותר עוצר בשגיאה. סיסמאות לא מודפסות
import { prisma } from './db.js'
import { ensureStaffAccount, type StaffRole } from './services/accounts.js'

// קורא משתנה סביבה חובה. אם חסר, עוצר עם הודעה ברורה בלי להדפיס ערכים
function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is missing in .env (see .env.example)`)
  return value
}

// מריץ את ה-seed לתפקיד שהתקבל בשורת הפקודה (admin או agent)
async function main() {
  const role = process.argv[2] as StaffRole
  if (role !== 'admin' && role !== 'agent') throw new Error('usage: tsx src/seed.ts admin|agent')
  const prefix = role === 'admin' ? 'SEED_ADMIN' : 'SEED_AGENT'
  const email = required(`${prefix}_EMAIL`)
  const result = await ensureStaffAccount(prisma, {
    role,
    email,
    name: process.env[`${prefix}_NAME`]?.trim() || (role === 'admin' ? 'Admin' : 'Agent'),
    password: required(`${prefix}_PASSWORD`),
  })
  console.log(`${role} (${email}): ${result === 'created' ? 'created' : 'already exists, unchanged'}`)
}

main()
  .catch((err) => {
    console.error('Seed failed:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
