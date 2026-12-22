// טיוטה, אישור, תור שליחה ו-worker (מתכונים E08, E08a, בדיקות קבלה 8, 10)
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, describe, it } from 'node:test'
import { resetTestData, startWorker, stopService, type Service } from '../scripts/lib/test-support.js'
import { call, inbound, loginAdmin, loginAgent, prisma, waitFor } from './helpers.js'

// בדיקות טיוטה, אישור, תור שליחה ו-worker
describe('drafts, approval and the outbox worker', () => {
  let cookie = ''
  let worker: Service | null = null
  before(async () => {
    await resetTestData(prisma)
    cookie = await loginAgent()
  })
  after(async () => {
    if (worker) await stopService(worker)
    await prisma.$disconnect()
  })

  // מאשר תשובה לפנייה עם מזהה פעולה נתון
  const approve = (ticketId: number, clientRequestId: string, body: string) =>
    call(`/api/tickets/${ticketId}/replies`, { method: 'POST', cookie, body: { clientRequestId, body } })

  // שמירת טיוטה לא יוצרת פריט בתור
  it('a saved draft does not create an outbox item', async () => {
    const t = await inbound('course-login.json')
    const first = await call(`/api/tickets/${t.ticketId}/draft`, { method: 'PUT', cookie, body: { body: 'טיוטה ראשונה' } })
    assert.equal(first.status, 200)
    const second = await call(`/api/tickets/${t.ticketId}/draft`, { method: 'PUT', cookie, body: { body: 'טיוטה שנייה', version: first.body.version } })
    assert.equal(second.status, 200)
    const stale = await call(`/api/tickets/${t.ticketId}/draft`, { method: 'PUT', cookie, body: { body: 'ישנה', version: first.body.version } })
    assert.equal(stale.status, 409)
    assert.equal((await prisma.draft.findFirstOrThrow()).body, 'טיוטה שנייה')
    assert.equal(await prisma.outbox.count(), 0)
  })

  // אישור יוצר הודעה ופריט אחד; לחיצה כפולה וניסיון חוזר לא מכפילים
  it('approval creates one message and one queued item; a double click and a retry do not duplicate', async () => {
    const t = await prisma.ticket.findFirstOrThrow()
    const id = randomUUID()
    const results = await Promise.all([approve(t.id, id, 'תשובה מאושרת'), approve(t.id, id, 'תשובה מאושרת')])
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 202])
    assert.equal(results[0].body.outboxId, results[1].body.outboxId)
    const retry = await approve(t.id, id, 'תשובה מאושרת')
    assert.equal(retry.body.outboxId, results[0].body.outboxId)
    assert.equal(await prisma.outbox.count(), 1)
    assert.equal(await prisma.message.count({ where: { direction: 'outbound' } }), 1)
    const item = await prisma.outbox.findFirstOrThrow({ include: { message: true } })
    assert.equal(item.status, 'pending')
    assert.equal(item.message.toEmail, 'student@example.test')
    assert.equal(item.message.externalMessageId, null)
    assert.equal(await prisma.draft.count(), 0, 'the approved draft is cleared in the same transaction')
  })

  // אותו מזהה פעולה עם תוכן אחר נדחה
  it('the same request id with a different body is rejected', async () => {
    const item = await prisma.outbox.findFirstOrThrow({ include: { message: true } })
    const r = await approve(item.message.ticketId, item.clientRequestId, 'תוכן אחר')
    assert.equal(r.status, 409)
    assert.equal(r.body.error, 'IDEMPOTENCY_KEY_REUSED')
  })

  // הנמען נקבע לפי הפנייה ולא לפי הלקוח
  it('the recipient comes from the ticket, not from the client', async () => {
    const t = await prisma.ticket.findFirstOrThrow()
    const r = await call(`/api/tickets/${t.id}/replies`, { method: 'POST', cookie, body: { clientRequestId: randomUUID(), body: 'x', to: 'attacker@example.test' } })
    assert.equal(r.status, 400)
  })

  // ה-worker מסמן sent רק אחרי אישור ספק ה-mock
  it('the worker prints WORKER_READY, then marks the reply sent only after the mock provider confirms', async () => {
    worker = await startWorker()
    assert.match(worker.output(), /WORKER_READY mode=mock/)
    const item = await waitFor(() => prisma.outbox.findFirst({ where: { status: 'sent' }, include: { message: true } }))
    assert.ok(item.providerMessageId)
    assert.equal(item.message.externalMessageId, item.providerMessageId)
    assert.equal(await prisma.mockMailbox.count(), 1)
    assert.ok(await prisma.auditEvent.findFirst({ where: { action: 'reply.sent', actorType: 'system' } }))
  })

  // תשובה להודעה שנשלחה חוזרת לאותה פנייה
  it('a reply to the sent message threads back to the same ticket', async () => {
    const sent = await prisma.message.findFirstOrThrow({ where: { direction: 'outbound' } })
    const r = await inbound('course-login-reply.json', { messageId: 'reply-to-outbound-001', inReplyTo: sent.externalMessageId })
    assert.equal(r.outcome, 'appended')
    assert.equal(r.ticketId, sent.ticketId)
  })

  // כשל ודאי של הספק: 3 ניסיונות ואז failed, בלי sent
  it('a definite provider failure is retried and then marked failed, never sent', async () => {
    const t = await inbound('course-question.json', { messageId: 'fail-001', from: 'mail-fail@example.test' })
    await approve(t.ticketId, randomUUID(), 'תשובה שתיכשל')
    const item = await waitFor(() => prisma.outbox.findFirst({ where: { status: 'failed' } }))
    assert.equal(item.attempts, 3)
    assert.equal(item.providerMessageId, null)
    assert.equal(await prisma.mockMailbox.count({ where: { outboxId: item.id } }), 0)
  })

  // תוצאה לא ידועה לא נשלחת שוב אוטומטית
  it('an unknown outcome is not sent again automatically', async () => {
    const t = await inbound('course-question.json', { messageId: 'unknown-001', from: 'mail-unknown@example.test' })
    await approve(t.ticketId, randomUUID(), 'תשובה עם תוצאה לא ידועה')
    const item = await waitFor(() => prisma.outbox.findFirst({ where: { status: 'unknown' } }))
    await new Promise((r) => setTimeout(r, 1500))
    const later = await prisma.outbox.findUniqueOrThrow({ where: { id: item.id } })
    assert.equal(later.status, 'unknown')
    assert.equal(later.attempts, 1)
    assert.equal(await prisma.mockMailbox.count({ where: { outboxId: item.id } }), 1)
  })

  // מנהל רואה פריטים שנכשלו; נציג מקבל 403; החזרה לתור לא מכפילה תוצאה
  it('admin sees failed and unknown items; an agent gets 403; requeue of an unknown item keeps one mock result', async () => {
    const admin = await loginAdmin()
    const list = await call('/api/admin/outbox', { cookie: admin })
    assert.deepEqual(list.body.items.map((i: { status: string }) => i.status).sort(), ['failed', 'unknown'])
    assert.equal(list.body.items[0].message.body, undefined, 'no message body in the admin view')
    assert.equal((await call('/api/admin/outbox', { cookie })).status, 403)
    const unknown = list.body.items.find((i: { status: string }) => i.status === 'unknown')
    assert.equal((await call(`/api/admin/outbox/${unknown.id}/requeue`, { method: 'POST', cookie: admin, body: {} })).status, 200)
    // ספק ה-mock מחזיר את אותה תוצאה לאותו פריט, אבל הנמען הזה מדמה שוב "לא ידוע"
    await waitFor(() => prisma.outbox.findFirst({ where: { id: unknown.id, status: 'unknown', attempts: 1, lastError: { not: null } } }))
    assert.equal(await prisma.mockMailbox.count({ where: { outboxId: unknown.id } }), 1)
    const sentItem = await prisma.outbox.findFirstOrThrow({ where: { status: 'sent' } })
    assert.equal((await call(`/api/admin/outbox/${sentItem.id}/requeue`, { method: 'POST', cookie: admin, body: {} })).status, 409)
  })

  // אחרי קריסה באמצע שליחה הפריט הופך ל-unknown ולא נשלח שוב
  it('after a crash mid-send the item becomes unknown and is not resent', async () => {
    await stopService(worker!)
    worker = null
    const t = await inbound('course-question.json', { messageId: 'crash-001' })
    const r = await approve(t.ticketId, randomUUID(), 'תשובה בזמן קריסה')
    // מדמים worker שתפס את הפריט וקרס לפני שעדכן תוצאה: processing עם lease שפג
    await prisma.outbox.update({ where: { id: r.body.outboxId }, data: { status: 'processing', attempts: 1, leaseUntil: new Date(Date.now() - 1000) } })
    worker = await startWorker(undefined, 'worker-after-crash')
    assert.match(worker.output(), /recovered=1/)
    const item = await prisma.outbox.findUniqueOrThrow({ where: { id: r.body.outboxId } })
    assert.equal(item.status, 'unknown')
    await new Promise((res) => setTimeout(res, 1000))
    assert.equal(await prisma.mockMailbox.count({ where: { outboxId: item.id } }), 0)
    assert.equal((await prisma.outbox.findUniqueOrThrow({ where: { id: item.id } })).status, 'unknown')
  })

  // אישור שנכשל משאיר את הטיוטה
  it('a failed approval keeps the draft', async () => {
    const t = await inbound('course-question.json', { messageId: 'draft-keep-001' })
    await call(`/api/tickets/${t.ticketId}/draft`, { method: 'PUT', cookie, body: { body: 'טיוטה שחייבת להישמר' } })
    const r = await approve(t.ticketId, randomUUID(), '')
    assert.equal(r.status, 400)
    assert.equal((await prisma.draft.findFirstOrThrow({ where: { ticketId: t.ticketId } })).body, 'טיוטה שחייבת להישמר')
  })
})
