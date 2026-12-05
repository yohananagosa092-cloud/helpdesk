import { prisma } from './db.js'

// בדיקת Prisma: שומר פנייה לדוגמה (נתונים מומצאים), קורא אותה בחזרה ומדפיס את התוצאה
async function main() {
  // כתיבה: יוצרים רשומת דוגמה סינתטית
  const created = await prisma.ticket.create({
    data: {
      subject: 'Sample ticket (synthetic test data)',
      body: 'This record was created by db-check.ts to test Prisma write/read.',
      senderEmail: 'student@example.com',
      category: 'TECHNICAL_QUESTION',
    },
  })
  console.log('WRITE ok ->', created)

  // קריאה: מביאים את אותה רשומה מהמסד לפי ה-id שלה
  const readBack = await prisma.ticket.findUnique({ where: { id: created.id } })
  console.log('READ  ok ->', readBack)

  // משווים שמה שנקרא זהה למה שנשמר
  const same = readBack?.subject === created.subject && readBack?.senderEmail === created.senderEmail
  console.log(same ? 'RESULT: PASS (write + read match)' : 'RESULT: FAIL')

  // סופרים כמה פניות יש במסד בסך הכול
  console.log('Total tickets in DB:', await prisma.ticket.count())
  if (!same) process.exitCode = 1
}

// מריצים את הבדיקה ותמיד סוגרים את החיבור למסד בסוף
main()
  .catch((err) => {
    console.error('RESULT: FAIL', err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
