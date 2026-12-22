// קליטת הודעות תרגול מקובצי fixture (מתכונים E02, E07). לפיתוח בלבד, בלי endpoint ציבורי.
// הרצה: npm run demo:inbox                      -> קולט את course-login.json
//        npm run demo:inbox -- course-login-reply.json course-login-spoof.json
// מדפיס רק את מזהי הפנייה וההודעה ומה קרה (created / appended / followup / duplicate)
import { prisma } from '../src/db.js'
import { readFixture } from '../src/lib/fixtures.js'
import { fixtureInboundAdapter, receiveInboundMessage } from '../src/services/inbound.js'

// מריץ קליטה לכל קובץ שהתקבל בשורת הפקודה
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('demo:inbox is for development only')
  const files = process.argv.slice(2)
  for (const file of files.length ? files : ['course-login.json']) {
    const event = fixtureInboundAdapter.toEvent(readFixture(`inbound/${file}`))
    const r = await receiveInboundMessage(prisma, event)
    const extra = r.threadRejected ? ' (sender did not match: not added to the existing thread)' : ''
    console.log(`${event.messageId}: ${r.outcome} -> ticket ${r.ticketId}, message ${r.messageId}${extra}`)
  }
}

main()
  .catch((err) => {
    console.error('demo:inbox failed:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
