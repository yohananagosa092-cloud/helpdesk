// נתוני ההדגמה הקבועים (מתכון E02a): שלוש פניות תרגול סינתטיות.
// מכניס רק פניות חסרות. ריצה חוזרת לא מכפילה ולא מחזירה למצב ההתחלתי פנייה שנציג כבר שינה.
import type { PrismaClient } from '../../generated/prisma/client.js'
import { readFixture } from '../lib/fixtures.js'
import { fixtureInboundAdapter, receiveInboundMessage } from './inbound.js'
import type { TicketCategoryValue, TicketStatusValue } from './tickets.js'

// שלוש פניות התרגול והמצב ההתחלתי שלהן: 2 open ו-1 resolved; 2 שאלות כלליות ובקשת החזר אחת
export const DEMO_TICKETS: { file: string; messageId: string; status: TicketStatusValue; category: TicketCategoryValue }[] = [
  { file: 'inbound/course-login.json', messageId: 'course-login-001', status: 'open', category: 'general_question' },
  { file: 'inbound/course-refund.json', messageId: 'course-refund-001', status: 'resolved', category: 'refund_request' },
  { file: 'inbound/course-question.json', messageId: 'course-question-001', status: 'open', category: 'general_question' },
]

// טוען את שלוש פניות התרגול. מחזיר לכל אחת אם נוצרה עכשיו או שכבר הייתה, ואת מצבה הנוכחי
export async function seedDemoData(prisma: PrismaClient) {
  const rows = []
  for (const demo of DEMO_TICKETS) {
    const result = await receiveInboundMessage(prisma, fixtureInboundAdapter.toEvent(readFixture(demo.file)))
    const created = result.outcome === 'created'
    // רק פנייה שנוצרה עכשיו מקבלת את מצב ההתחלה של התרגול. פנייה קיימת נשארת כמו שהיא
    if (created && (demo.status !== 'open' || demo.category !== 'general_question')) {
      await prisma.$transaction([
        prisma.ticket.update({ where: { id: result.ticketId }, data: { status: demo.status, category: demo.category } }),
        prisma.auditEvent.create({
          data: {
            ticketId: result.ticketId,
            action: 'demo.initial_state',
            actorType: 'system',
            details: { status: demo.status, category: demo.category, note: 'practice data' },
          },
        }),
      ])
    }
    const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: result.ticketId }, select: { status: true, category: true } })
    rows.push({ messageId: demo.messageId, ticketId: result.ticketId, created, status: ticket.status, category: ticket.category })
  }
  return rows
}
