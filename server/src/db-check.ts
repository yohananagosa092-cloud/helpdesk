import { prisma } from './db.js'

// בדיקת Prisma (ממטלה 1, עודכנה לסכמה של מטלה 2): שומרת פנייה עם הודעה (נתונים מומצאים),
// קוראת אותן בחזרה ומדפיסה אם מה שנקרא זהה למה שנשמר
async function main() {
  // כתיבה: פנייה והודעה נכנסת סינתטיות, בעסקה אחת
  const created = await prisma.ticket.create({
    data: {
      subject: 'Sample ticket (synthetic test data)',
      requesterEmail: 'student@example.com',
      category: 'technical_question',
      messages: {
        create: {
          direction: 'inbound',
          fromEmail: 'student@example.com',
          toEmail: 'support@helpdesk.local',
          subject: 'Sample ticket (synthetic test data)',
          body: 'This record was created by db-check.ts to test Prisma write/read.',
          provider: 'db-check',
          externalMessageId: `db-check-${Date.now()}`,
        },
      },
    },
    include: { messages: true },
  })
  console.log('WRITE ok -> ticket', created.id, 'message', created.messages[0].id)

  // קריאה: מביאים את אותה פנייה עם ההודעות שלה
  const readBack = await prisma.ticket.findUnique({ where: { id: created.id }, include: { messages: true } })
  console.log('READ  ok -> ticket', readBack?.id, 'messages', readBack?.messages.length)

  // משווים שמה שנקרא זהה למה שנשמר
  const same =
    readBack?.subject === created.subject &&
    readBack?.requesterEmail === created.requesterEmail &&
    readBack?.messages[0]?.body === created.messages[0].body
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
