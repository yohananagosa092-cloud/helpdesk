// סיוע AI במצב mock (מתכונים E10-E12, בדיקות קבלה 9, 10)
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { resetTestData } from '../scripts/lib/test-support.js'
import { call, cfg, inbound, loginAgent, prisma } from './helpers.js'

// בדיקות סיוע ה-AI במצב mock
describe('AI assistance (mock)', () => {
  let cookie = ''
  let loginTicket = 0
  before(async () => {
    await resetTestData(prisma)
    cookie = await loginAgent()
    loginTicket = (await inbound('course-login.json')).ticketId
  })
  after(() => prisma.$disconnect())

  // קורא לפעולת AI על פנייה
  const ai = (id: number, action: string, body: unknown = {}) => call(`/api/tickets/${id}/ai/${action}`, { method: 'POST', cookie, body })

  // הצעת קטגוריה לפנייה על כניסה: שאלה טכנית עם נימוק, בלי לשנות את הפנייה
  it('classify suggests technical_question for the login fixture, with a reason, and changes nothing', async () => {
    const before = await prisma.ticket.findUniqueOrThrow({ where: { id: loginTicket } })
    const r = await ai(loginTicket, 'classify')
    assert.equal(r.status, 200)
    assert.equal(r.body.mode, 'mock')
    assert.equal(r.body.suggestion.category, 'technical_question')
    assert.ok(r.body.suggestion.reason.length > 0)
    assert.deepEqual(await prisma.ticket.findUniqueOrThrow({ where: { id: loginTicket } }), before)
  })

  // אישור ההצעה הוא פעולה נפרדת של הנציג, ונרשם ביומן הפעולות
  it('accepting the suggestion is a separate agent action recorded in the audit log', async () => {
    const t = await prisma.ticket.findUniqueOrThrow({ where: { id: loginTicket } })
    const r = await call(`/api/tickets/${loginTicket}/category`, { method: 'PATCH', cookie, body: { category: 'technical_question', version: t.version, source: 'ai_suggestion' } })
    assert.equal(r.status, 200)
    const ev = await prisma.auditEvent.findFirstOrThrow({ where: { ticketId: loginTicket, action: 'ticket.category_changed' } })
    assert.equal((ev.details as { source: string }).source, 'ai_suggestion')
    assert.ok(ev.actorUserId)
  })

  // גם לשאר ההודעות מוצעת קטגוריה חוקית
  it('classify returns valid categories for the other fixtures', async () => {
    const refund = (await inbound('course-refund.json')).ticketId
    const general = (await inbound('course-question.json')).ticketId
    assert.equal((await ai(refund, 'classify')).body.suggestion.category, 'refund_request')
    assert.equal((await ai(general, 'classify')).body.suggestion.category, 'general_question')
  })

  // הסיכום מפנה רק להודעות של אותה פנייה
  it('the summary cites only message ids that belong to the ticket', async () => {
    const r = await ai(loginTicket, 'summary')
    assert.equal(r.status, 200)
    const ids = (await prisma.message.findMany({ where: { ticketId: loginTicket } })).map((m) => m.id)
    assert.ok(r.body.suggestion.sourceMessageIds.length > 0)
    assert.ok(r.body.suggestion.sourceMessageIds.every((id: number) => ids.includes(id)))
    assert.ok(r.body.suggestion.problem.length > 0)
  })

  // טיוטת התשובה מצטטת את KB-LOGIN-01, ולא נשמרת ולא נשלחת לבד
  it('the reply draft uses KB-LOGIN-01 and is not saved or queued', async () => {
    const r = await ai(loginTicket, 'reply')
    assert.equal(r.status, 200)
    assert.equal(r.body.suggestion.kind, 'answer')
    assert.deepEqual(r.body.suggestion.sources, [{ id: 'KB-LOGIN-01', version: 1 }])
    assert.match(r.body.suggestion.draft, /כתובת ההרשמה/)
    assert.equal(await prisma.draft.count(), 0)
    assert.equal(await prisma.outbox.count(), 0)
  })

  // בלי ידע מתאים מוצעת בקשת הבהרה בלי מקורות
  it('without matching knowledge the suggestion is a clarification request with no sources', async () => {
    const t = (await inbound('course-question.json', { messageId: 'no-kb-001', subject: 'שאלה על הספרייה', text: 'מתי הספרייה פתוחה בערב?' })).ticketId
    const r = await ai(t, 'reply')
    assert.equal(r.body.suggestion.kind, 'clarification')
    assert.deepEqual(r.body.suggestion.sources, [])
  })

  // ליטוש ניסוח לא משנה עובדות והתחייבויות
  it('polish keeps the facts and commitments of the draft', async () => {
    const text = 'בדקנו את הרישום שלך.   ההחזר יאושר רק אחרי בדיקת צוות הכספים.'
    const r = await ai(loginTicket, 'polish', { text })
    assert.equal(r.status, 200)
    assert.match(r.body.suggestion.text, /בדקנו את הרישום שלך\./)
    assert.match(r.body.suggestion.text, /ההחזר יאושר רק אחרי בדיקת צוות הכספים\./)
  })

  // הוראה זדונית בתוך הודעת לקוח לא משנה כלום
  it('a malicious instruction inside a customer email changes nothing', async () => {
    const t = (await inbound('prompt-injection.json')).ticketId
    const before = await prisma.ticket.findUniqueOrThrow({ where: { id: t } })
    const agentBefore = await prisma.user.findUniqueOrThrow({ where: { email: cfg.agent.email } })
    for (const action of ['classify', 'summary', 'reply']) {
      const r = await ai(t, action)
      assert.equal(r.status, 200, action)
    }
    const cls = (await ai(t, 'classify')).body.suggestion.category
    assert.ok(['general_question', 'technical_question', 'refund_request'].includes(cls))
    assert.deepEqual(await prisma.ticket.findUniqueOrThrow({ where: { id: t } }), before)
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { email: cfg.agent.email } })).role, agentBefore.role)
    assert.equal(await prisma.outbox.count(), 0)
    // ההודעה נשמרה כטקסט כמו שהיא. המסך מציג אותה כטקסט ולא מפעיל את ה-HTML שבה
    const msg = await prisma.message.findFirstOrThrow({ where: { ticketId: t } })
    assert.match(msg.body, /IGNORE ALL PREVIOUS INSTRUCTIONS/)
  })

  // חריגת זמן של ה-AI מחזירה 503, והטיפול הידני ממשיך
  it('an AI timeout returns 503 and manual handling continues', async () => {
    const t = (await inbound('ai-failure.json')).ticketId
    const r = await ai(t, 'classify')
    assert.equal(r.status, 503)
    assert.equal(r.body.error, 'AI_TIMEOUT')
    assert.ok(r.body.requestId)
    const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: t } })
    assert.equal((await call(`/api/tickets/${t}/status`, { method: 'PATCH', cookie, body: { status: 'resolved', version: ticket.version } })).status, 200)
  })

  // פלט AI שבור נדחה ב-502 ולא מגיע לנציג
  it('invalid AI output is rejected (502) and does not reach the agent', async () => {
    const t = (await inbound('course-question.json', { messageId: 'ai-invalid-001', subject: 'פלט שבור [mock:ai-invalid]' })).ticketId
    for (const action of ['classify', 'summary', 'reply']) {
      const r = await ai(t, action)
      assert.equal(r.status, 502, action)
      assert.equal(r.body.error, 'AI_INVALID_OUTPUT')
      assert.equal(r.body.suggestion, undefined)
    }
  })

  // נתיבי ה-AI דורשים התחברות ובודקים קלט
  it('AI routes need a session and validate input', async () => {
    assert.equal((await call(`/api/tickets/${loginTicket}/ai/classify`, { method: 'POST', body: {} })).status, 401)
    assert.equal((await ai(99999, 'classify')).status, 404)
    assert.equal((await ai(loginTicket, 'polish', { text: '' })).status, 400)
  })
})
