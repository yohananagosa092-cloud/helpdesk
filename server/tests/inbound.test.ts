// קליטת דוא"ל ושרשור (מתכונים E02, E07, בדיקות קבלה 4, 7)
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { resetTestData, testPrisma } from '../scripts/lib/test-support.js'
import { readFixture } from '../src/lib/fixtures.js'
import { fixtureInboundAdapter, receiveInboundMessage } from '../src/services/inbound.js'
import { call, inbound, loginAgent, prisma } from './helpers.js'

// בדיקות קליטת דוא"ל ושרשור
describe('inbound email', () => {
  before(() => resetTestData(prisma))
  after(() => prisma.$disconnect())

  // הודעה חדשה פותחת פנייה פתוחה עם הודעה ואירוע מערכת
  it('a new message creates an open general_question ticket, an inbound message and a system event', async () => {
    const r = await inbound('course-login.json')
    assert.equal(r.outcome, 'created')
    const t = await prisma.ticket.findUniqueOrThrow({ where: { id: r.ticketId }, include: { messages: true, events: true } })
    assert.equal(t.status, 'open')
    assert.equal(t.category, 'general_question')
    assert.equal(t.requesterEmail, 'student@example.test')
    assert.equal(t.messages.length, 1)
    assert.equal(t.messages[0].externalMessageId, 'course-login-001')
    assert.equal(t.events[0].actorType, 'system')
    assert.equal(t.events[0].actorUserId, null)
  })

  // אותה הודעה נשמרת פעם אחת: ברצף, במקביל ואחרי הפעלה מחדש
  it('the same message is stored once: sequentially, in parallel and after a restart', async () => {
    assert.equal((await inbound('course-login.json')).outcome, 'duplicate')
    const parallel = await Promise.all(Array.from({ length: 5 }, () => inbound('course-login.json')))
    assert.ok(parallel.every((r) => r.outcome === 'duplicate'))
    // "הפעלה מחדש": לקוח Prisma חדש, כאילו התהליך עלה מחדש
    const fresh = testPrisma()
    try {
      const again = await receiveInboundMessage(fresh, fixtureInboundAdapter.toEvent(readFixture('inbound/course-login.json')))
      assert.equal(again.outcome, 'duplicate')
    } finally {
      await fresh.$disconnect()
    }
    assert.equal(await prisma.message.count({ where: { externalMessageId: 'course-login-001' } }), 1)
    assert.equal(await prisma.ticket.count(), 1)
  })

  // הודעה חדשה שמגיעה כמה פעמים במקביל נשמרת פעם אחת
  it('a brand-new message arriving in parallel is stored once', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => inbound('course-question.json')))
    assert.equal(results.filter((r) => r.outcome === 'created').length, 1)
    assert.equal(await prisma.message.count({ where: { externalMessageId: 'course-question-001' } }), 1)
  })

  // מזהה הודעה אחר הוא הודעה חדשה
  it('a changed messageId is a new message', async () => {
    const r = await inbound('course-question.json', { messageId: 'course-question-002' })
    assert.equal(r.outcome, 'created')
  })

  // הודעה בלי מזהה חיצוני נדחית
  it('a message without an external id is rejected', async () => {
    // הבדיקה של הקלט נכשלת עוד לפני שהשירות נקרא, לכן עוטפים בפונקציה אסינכרונית
    await assert.rejects(async () => inbound('course-login.json', { messageId: '' }))
    assert.equal(await prisma.message.count({ where: { externalMessageId: '' } }), 0)
  })

  // תשובה של הפונה מצטרפת לפנייה בלי לשנות את המצב
  it('a known reply from the requester joins the ticket without changing its status', async () => {
    const original = await prisma.ticket.findFirstOrThrow({ where: { messages: { some: { externalMessageId: 'course-login-001' } } } })
    const r = await inbound('course-login-reply.json')
    assert.equal(r.outcome, 'appended')
    assert.equal(r.ticketId, original.id)
    const now = await prisma.ticket.findUniqueOrThrow({ where: { id: original.id } })
    assert.equal(now.status, original.status)
    assert.equal(now.version, original.version)
    assert.equal(await prisma.message.count({ where: { ticketId: original.id } }), 2)
  })

  // שולח אחר שמצטט מזהה מוכר לא מוזרק לשיחה
  it('a different sender citing a known message id is not injected into the thread', async () => {
    const original = await prisma.ticket.findFirstOrThrow({ where: { messages: { some: { externalMessageId: 'course-login-001' } } } })
    const r = await inbound('course-login-spoof.json')
    assert.notEqual(r.ticketId, original.id)
    assert.equal(r.threadRejected, true)
    assert.equal(await prisma.message.count({ where: { ticketId: original.id } }), 2)
  })

  // נושא דומה לבד לא משרשר הודעה
  it('a same subject alone does not thread a message', async () => {
    const r = await inbound('course-login.json', { messageId: 'same-subject-001', subject: 'Re: לא מצליח להיכנס לקורס' })
    assert.equal(r.outcome, 'created')
  })

  // תשובה לפנייה סגורה פותחת פנייה חדשה מקושרת
  it('a reply to a closed ticket opens a new open ticket linked by parentTicketId', async () => {
    const cookie = await loginAgent()
    const original = await prisma.ticket.findFirstOrThrow({ where: { messages: { some: { externalMessageId: 'course-login-001' } } } })
    let version = original.version
    for (const status of ['resolved', 'closed']) {
      const res = await call(`/api/tickets/${original.id}/status`, { method: 'PATCH', cookie, body: { status, version } })
      assert.equal(res.status, 200)
      version = res.body.version
    }
    const r = await inbound('course-login-reply.json', { messageId: 'course-login-reply-002' })
    assert.equal(r.outcome, 'followup')
    const followUp = await prisma.ticket.findUniqueOrThrow({ where: { id: r.ticketId } })
    assert.equal(followUp.status, 'open')
    assert.equal(followUp.parentTicketId, original.id)
    assert.equal((await prisma.ticket.findUniqueOrThrow({ where: { id: original.id } })).status, 'closed')
    const details = (await call(`/api/tickets/${original.id}`, { cookie })).body
    assert.deepEqual(details.followUps.map((f: { id: number }) => f.id), [followUp.id])
  })
})
