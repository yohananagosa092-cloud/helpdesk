// טעינת שלוש פניות התרגול (מתכון E02a). לפיתוח בלבד. בטוח להרצה חוזרת.
// הרצה: npm run demo:seed
// בהכנסה ראשונה צפוי: 3 פניות, 2 open, 1 resolved, 0 closed; 2 שאלות כלליות ובקשת החזר אחת
import { prisma } from '../src/db.js'
import { seedDemoData } from '../src/services/demoData.js'

// מריץ את הטעינה ומדפיס טבלת מצב לשלוש פניות התרגול בלבד
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('demo:seed is for development only')
  const rows = await seedDemoData(prisma)
  console.table(rows)
  const count = (key: 'status' | 'category', value: string) => rows.filter((r) => r[key] === value).length
  console.log(
    `practice data: ${rows.length} tickets | open ${count('status', 'open')}, resolved ${count('status', 'resolved')}, closed ${count('status', 'closed')}` +
      ` | general ${count('category', 'general_question')}, technical ${count('category', 'technical_question')}, refund ${count('category', 'refund_request')}`,
  )
}

main()
  .catch((err) => {
    console.error('demo:seed failed:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
