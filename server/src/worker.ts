// worker נפרד לתור השליחה (מתכון E08a). הפעלה: npm run dev:outbox (במסוף נפרד), עצירה: Ctrl+C
// בהפעלה: בודק חיבור למסד ולטבלאות, מעביר ל-unknown פריטים שנתקעו בקריסה קודמת, ומדפיס WORKER_READY
import { prisma } from './db.js'
import { log } from './lib/logger.js'
import { createOutboundAdapter } from './services/mail.js'
import { processNext, recoverExpiredLeases } from './services/outbox.js'

const POLL_MS = Number(process.env.WORKER_POLL_MS ?? 1000)
let stopping = false

// בודק שהמסד זמין ושטבלת התור קיימת, לפני שמתחילים לעבד
async function checkReady() {
  await prisma.$queryRaw`SELECT 1`
  await prisma.outbox.count()
}

// לולאת העבודה: מעבד פריטים כל עוד יש, ואז ממתין מעט ובודק שוב
async function main() {
  const adapter = createOutboundAdapter(prisma)
  await checkReady()
  const recovered = await recoverExpiredLeases(prisma)
  // שורה שבדיקות ומסמכים מחכים לה. לא מודפסים כאן סודות או כתובת המסד
  console.log(`WORKER_READY mode=${adapter.name} recovered=${recovered}`)

  while (!stopping) {
    try {
      await recoverExpiredLeases(prisma)
      while (!stopping && (await processNext(prisma, adapter)) !== null) {
        // ממשיכים לפריט הבא בלי להמתין
      }
    } catch (err) {
      log({ action: 'worker.loop', result: 'error', code: (err as { code?: string }).code ?? 'UNEXPECTED' })
    }
    await new Promise((r) => setTimeout(r, POLL_MS))
  }
  await prisma.$disconnect()
}

// עצירה מסודרת ב-Ctrl+C: מסיימים את הפריט הנוכחי ויוצאים
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stopping = true
  })
}

main().catch(async (err) => {
  console.error('WORKER_FAILED', err instanceof Error ? err.message : err)
  await prisma.$disconnect()
  process.exit(1)
})
