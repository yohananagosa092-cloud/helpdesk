// פניות, נתוני תרגול, רשימה, לוח בקרה, מצבים ותחרות (מתכונים E02a-E06, בדיקות קבלה 4, 5, 6)
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { resetTestData } from '../scripts/lib/test-support.js'
import { seedDemoData } from '../src/services/demoData.js'
import { call, loginAgent, prisma } from './helpers.js'

// בדיקות ליבת הפניות: נתוני תרגול, רשימה, לוח בקרה ומצבים
describe('tickets core', () => {
  let cookie = ''
  before(async () => {
    await resetTestData(prisma)
    cookie = await loginAgent()
  })
  after(() => prisma.$disconnect())

  // טעינה ראשונה של נתוני התרגול נותנת את הספירות שהוגדרו, וטעינה חוזרת לא מוסיפה
  it('demo seed: first load gives 3 tickets, 2 open + 1 resolved, 2 general + 1 refund; rerun adds nothing', async () => {
    const first = await seedDemoData(prisma)
    assert.deepEqual(first.map((r) => r.created), [true, true, true])
    const dash = (await call('/api/dashboard', { cookie })).body
    assert.deepEqual(dash.byStatus, { open: 2, resolved: 1, closed: 0 })
    assert.deepEqual(dash.byCategory, { general_question: 2, technical_question: 0, refund_request: 1 })
    assert.equal(dash.total, 3)
    const second = await seedDemoData(prisma)
    assert.deepEqual(second.map((r) => r.created), [false, false, false])
    assert.equal(await prisma.ticket.count(), 3)
    assert.equal(await prisma.message.count(), 3)
  })

  // טעינה חוזרת של נתוני התרגול לא מבטלת שינוי של נציג
  it('seed rerun does not undo a change made by an agent', async () => {
    const login = await prisma.ticket.findFirstOrThrow({ where: { messages: { some: { externalMessageId: 'course-login-001' } } } })
    assert.equal((await call(`/api/tickets/${login.id}/status`, { method: 'PATCH', cookie, body: { status: 'resolved', version: login.version } })).status, 200)
    await seedDemoData(prisma)
    assert.equal((await prisma.ticket.findUniqueOrThrow({ where: { id: login.id } })).status, 'resolved')
    // מחזירים למצב פתוח (מעבר חוקי), כדי שהבדיקות הבאות יתחילו מהספירות של התרגול
    const now = await prisma.ticket.findUniqueOrThrow({ where: { id: login.id } })
    assert.equal((await call(`/api/tickets/${login.id}/status`, { method: 'PATCH', cookie, body: { status: 'open', version: now.version } })).status, 200)
  })

  // סינון, חיפוש, מיון ועימוד תואמים למסד
  it('list: filters, search, sort and pagination match the database', async () => {
    const all = (await call('/api/tickets', { cookie })).body
    assert.equal(all.total, 3)
    const times = all.items.map((t: { updatedAt: string }) => new Date(t.updatedAt).getTime())
    assert.deepEqual(times, [...times].sort((a, b) => b - a))
    assert.equal((await call('/api/tickets?status=open', { cookie })).body.total, 2)
    assert.equal((await call('/api/tickets?status=resolved&category=refund_request', { cookie })).body.total, 1)
    assert.equal((await call('/api/tickets?q=' + encodeURIComponent('להיכנס'), { cookie })).body.total, 1)
    assert.equal((await call('/api/tickets?q=REFUND.STUDENT', { cookie })).body.total, 1)
    const p1 = (await call('/api/tickets?pageSize=2&page=1', { cookie })).body
    const p2 = (await call('/api/tickets?pageSize=2&page=2', { cookie })).body
    assert.equal(p1.items.length, 2)
    assert.equal(p2.items.length, 1)
    const ids = [...p1.items, ...p2.items].map((t: { id: number }) => t.id)
    assert.equal(new Set(ids).size, 3)
    assert.equal(p1.items[0].body, undefined, 'list does not return message bodies')
  })

  // פרמטרים לא חוקיים ברשימה נדחים ב-400
  it('list: invalid parameters are rejected with 400', async () => {
    for (const q of ['status=deleted', 'category=x', 'pageSize=500', 'page=0', 'page=abc']) {
      assert.equal((await call(`/api/tickets?${q}`, { cookie })).status, 400, q)
    }
  })

  // ספירות לוח הבקרה שוות לספירות הרשימות המסוננות
  it('dashboard counts equal the counts of the filtered lists', async () => {
    const dash = (await call('/api/dashboard', { cookie })).body
    for (const s of ['open', 'resolved', 'closed']) {
      assert.equal((await call(`/api/tickets?status=${s}`, { cookie })).body.total, dash.byStatus[s], s)
    }
    for (const c of ['general_question', 'technical_question', 'refund_request']) {
      assert.equal((await call(`/api/tickets?category=${c}`, { cookie })).body.total, dash.byCategory[c], c)
    }
    assert.equal(dash.byStatus.open + dash.byStatus.resolved + dash.byStatus.closed, dash.total)
    assert.ok(dash.recentOpen.length >= 1)
  })

  // מסך הפרטים: הודעות לפי סדר, היסטוריה, 404 ו-400
  it('details: messages in order, history, 404 for a missing ticket, 400 for a bad id', async () => {
    const t = await prisma.ticket.findFirstOrThrow({ orderBy: { id: 'asc' } })
    const d = (await call(`/api/tickets/${t.id}`, { cookie })).body
    assert.equal(d.messages.length, 1)
    assert.ok(d.events.some((e: { action: string }) => e.action === 'ticket.created_from_email'))
    assert.deepEqual(d.allowedTransitions, d.status === 'open' ? ['resolved'] : ['open', 'closed'])
    assert.equal((await call('/api/tickets/99999', { cookie })).status, 404)
    assert.equal((await call('/api/tickets/abc', { cookie })).status, 400)
  })

  // רצף המצבים המלא נשמר, עם גרסה ואירוע לכל שלב
  it('status flow open -> resolved -> open -> resolved -> closed is kept, with version and audit', async () => {
    // פנייה שעוד לא שינו לה מצב בבדיקות הקודמות, כדי שספירת האירועים תהיה מדויקת
    const t = await prisma.ticket.findFirstOrThrow({ where: { status: 'open', events: { none: { action: 'ticket.status_changed' } } } })
    let version = t.version
    for (const status of ['resolved', 'open', 'resolved', 'closed']) {
      const r = await call(`/api/tickets/${t.id}/status`, { method: 'PATCH', cookie, body: { status, version } })
      assert.equal(r.status, 200, `${status}: ${JSON.stringify(r.body)}`)
      assert.equal(r.body.version, version + 1)
      version = r.body.version
    }
    const saved = await prisma.ticket.findUniqueOrThrow({ where: { id: t.id } })
    assert.equal(saved.status, 'closed')
    assert.equal(await prisma.auditEvent.count({ where: { ticketId: t.id, action: 'ticket.status_changed' } }), 4)
    // closed הוא סופי: אי אפשר לפתוח, לשנות קטגוריה או לכתוב טיוטה
    assert.equal((await call(`/api/tickets/${t.id}/status`, { method: 'PATCH', cookie, body: { status: 'open', version } })).status, 409)
    assert.equal((await call(`/api/tickets/${t.id}/category`, { method: 'PATCH', cookie, body: { category: 'refund_request', version } })).status, 409)
    assert.equal((await call(`/api/tickets/${t.id}/draft`, { method: 'PUT', cookie, body: { body: 'x' } })).status, 409)
    assert.equal((await prisma.ticket.findUniqueOrThrow({ where: { id: t.id } })).version, version)
  })

  // מעבר ישיר מפתוחה לסגורה נדחה בלי שינוי
  it('open -> closed directly is rejected without a change', async () => {
    const t = await prisma.ticket.findFirstOrThrow({ where: { status: 'open' } })
    const r = await call(`/api/tickets/${t.id}/status`, { method: 'PATCH', cookie, body: { status: 'closed', version: t.version } })
    assert.equal(r.status, 409)
    assert.equal(r.body.error, 'INVALID_TRANSITION')
    assert.deepEqual(await prisma.ticket.findUniqueOrThrow({ where: { id: t.id } }), t)
  })

  // עדכון עם גרסה ישנה מקבל 409 ולא דורס
  it('an update with an old version gets 409 and does not overwrite', async () => {
    const t = await prisma.ticket.findFirstOrThrow({ where: { status: 'open' } })
    assert.equal((await call(`/api/tickets/${t.id}/category`, { method: 'PATCH', cookie, body: { category: 'technical_question', version: t.version } })).status, 200)
    const stale = await call(`/api/tickets/${t.id}/status`, { method: 'PATCH', cookie, body: { status: 'resolved', version: t.version } })
    assert.equal(stale.status, 409)
    assert.equal(stale.body.error, 'VERSION_CONFLICT')
    const now = await prisma.ticket.findUniqueOrThrow({ where: { id: t.id } })
    assert.equal(now.status, 'open')
    assert.equal(now.category, 'technical_question')
  })

  // שתי בקשות במקביל עם אותה גרסה: רק אחת מצליחה
  it('two concurrent requests with the same version: exactly one wins', async () => {
    const t = await prisma.ticket.findFirstOrThrow({ where: { status: 'open' } })
    const body = { status: 'resolved', version: t.version }
    const results = await Promise.all([1, 2, 3].map(() => call(`/api/tickets/${t.id}/status`, { method: 'PATCH', cookie, body })))
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409])
    assert.equal((await prisma.ticket.findUniqueOrThrow({ where: { id: t.id } })).version, t.version + 1)
  })

  // ערכי מצב או קטגוריה לא חוקיים ו-JSON שבור נדחים
  it('invalid status or category values and malformed JSON are rejected', async () => {
    const t = await prisma.ticket.findFirstOrThrow()
    assert.equal((await call(`/api/tickets/${t.id}/status`, { method: 'PATCH', cookie, body: { status: 'deleted', version: t.version } })).status, 400)
    assert.equal((await call(`/api/tickets/${t.id}/category`, { method: 'PATCH', cookie, body: { category: 'spam', version: t.version } })).status, 400)
    const res = await fetch(`${process.env.API_URL}/api/tickets/${t.id}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie, origin: process.env.TEST_ORIGIN! },
      body: '{not json',
    })
    assert.equal(res.status, 400)
  })
})
