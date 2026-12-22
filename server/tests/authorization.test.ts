// בדיקות שליליות להרשאות (מתכון A26, בדיקת קבלה 2). רצות מול API אמיתי ומסד helpdesk_test בלבד.
// כל בדיקה של בקשה שנדחתה בודקת גם שהנתונים במסד לא השתנו.
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { resetTestData } from '../scripts/lib/test-support.js'
import { ensureStaffAccount } from '../src/services/accounts.js'
import { call, cfg, inbound, login, loginAdmin, loginAgent, prisma } from './helpers.js'

const USER_ROUTES: [string, string][] = [
  ['GET', '/api/users'],
  ['POST', '/api/users'],
  ['PATCH', '/api/users/some-id'],
  ['DELETE', '/api/users/some-id'],
  ['GET', '/api/admin/outbox'],
  ['POST', '/api/admin/outbox/1/requeue'],
]
const validCreate = { name: 'New Agent', email: 'authz.new@example.test', password: 'Valid-Passw0rd' }

// מטריצת ההרשאות: מי רשאי לעשות מה
describe('authorization matrix', () => {
  let agentId = ''
  before(async () => {
    await resetTestData(prisma)
    agentId = (await prisma.user.findUniqueOrThrow({ where: { email: cfg.agent.email } })).id
    await inbound('course-login.json')
  })
  after(() => prisma.$disconnect())

  // כל נתיב מנהל מחזיר 401 בלי התחברות
  it('every admin route returns 401 without a session (with trusted Origin and valid input)', async () => {
    for (const [method, path] of USER_ROUTES) {
      const r = await call(path, { method, body: method === 'GET' ? undefined : validCreate })
      assert.equal(r.status, 401, `${method} ${path}`)
    }
  })

  // כל נתיב מנהל מחזיר 403 לנציג, ושום דבר לא נכתב
  it('every admin route returns 403 for an agent, and nothing is written', async () => {
    const cookie = await loginAgent()
    const usersBefore = await prisma.user.count()
    for (const [method, path] of USER_ROUTES) {
      const r = await call(path.replace('some-id', agentId), { method, cookie, body: method === 'GET' ? undefined : validCreate })
      assert.equal(r.status, 403, `${method} ${path}`)
    }
    assert.equal(await prisma.user.count(), usersBefore)
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: agentId } })).role, 'agent')
  })

  // נתיבי הפניות: 401 בלי התחברות, ומותרים לנציג ולמנהל
  it('ticket routes return 401 without a session and are allowed for agent and admin', async () => {
    assert.equal((await call('/api/tickets')).status, 401)
    assert.equal((await call('/api/dashboard')).status, 401)
    assert.equal((await call('/api/tickets/1/status', { method: 'PATCH', body: { status: 'resolved', version: 1 } })).status, 401)
    for (const cookie of [await loginAgent(), await loginAdmin()]) {
      assert.equal((await call('/api/tickets', { cookie })).status, 200)
      assert.equal((await call('/api/dashboard', { cookie })).status, 200)
    }
  })

  // role:admin בגוף היצירה נדחה, והשרת אף פעם לא יוצר מנהל
  it('role:admin in the create body is rejected and the server never creates an admin', async () => {
    const cookie = await loginAdmin()
    const r = await call('/api/users', { method: 'POST', cookie, body: { ...validCreate, role: 'admin' } })
    assert.equal(r.status, 400)
    assert.equal(await prisma.user.count({ where: { email: validCreate.email } }), 0)
  })

  // PATCH לא יכול לשנות תפקיד או שדות שלא ברשימה
  it('PATCH cannot change role or other unlisted fields (mass assignment)', async () => {
    const cookie = await loginAdmin()
    for (const body of [{ role: 'admin' }, { name: 'x', role: 'admin' }, { emailVerified: true }, { id: 'other' }]) {
      const r = await call(`/api/users/${agentId}`, { method: 'PATCH', cookie, body })
      assert.equal(r.status, 400, JSON.stringify(body))
    }
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: agentId } })).role, 'agent')
  })

  // Origin זר או חסר נדחה ב-403 לפני כל שינוי
  it('a foreign or missing Origin is rejected with 403 before any change', async () => {
    const cookie = await loginAdmin()
    const ticket = await prisma.ticket.findFirstOrThrow()
    for (const origin of ['https://evil.example', null]) {
      assert.equal((await call('/api/users', { method: 'POST', cookie, origin, body: validCreate })).status, 403)
      assert.equal((await call(`/api/tickets/${ticket.id}/status`, { method: 'PATCH', cookie, origin, body: { status: 'resolved', version: ticket.version } })).status, 403)
    }
    assert.equal(await prisma.user.count({ where: { email: validCreate.email } }), 0)
    assert.equal((await prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } })).status, ticket.status)
    const signIn = await call('/api/auth/sign-in/email', { method: 'POST', origin: 'https://evil.example', body: { email: cfg.admin.email, password: cfg.admin.password } })
    assert.equal(signIn.status, 403)
    assert.equal(signIn.cookie, '')
  })

  // הרשמה ציבורית נשארת חסומה, גם עם role בגוף
  it('public sign-up stays blocked, also with role in the body', async () => {
    const r = await call('/api/auth/sign-up/email', { method: 'POST', body: { name: 'x', email: 'signup-probe@example.invalid', password: 'Synthetic-Probe-Passw0rd', role: 'admin' } })
    assert.equal(r.status, 400)
    assert.equal(await prisma.user.count({ where: { email: 'signup-probe@example.invalid' } }), 0)
  })

  // session שבור, מבוטל או שפג נדחה
  it('malformed, revoked and expired sessions are rejected', async () => {
    assert.equal((await call('/api/me', { cookie: 'better-auth.session_token=broken.value' })).status, 401)
    const revoked = await loginAgent()
    assert.equal((await call('/api/auth/sign-out', { method: 'POST', cookie: revoked, body: {} })).status, 200)
    assert.equal((await call('/api/tickets', { cookie: revoked })).status, 401)
    const expiring = await loginAgent()
    await prisma.session.updateMany({ where: { userId: agentId }, data: { expiresAt: new Date(Date.now() - 60_000) } })
    assert.equal((await call('/api/tickets', { cookie: expiring })).status, 401)
  })

  // שינוי תפקיד במסד חל כבר בבקשה הבאה
  it('a role change in the database applies to an existing session on the next request', async () => {
    await ensureStaffAccount(prisma, { name: 'Temp Admin', email: 'temp.admin@example.test', password: 'Temp-Admin-Passw0rd', role: 'admin' })
    const cookie = await login('temp.admin@example.test', 'Temp-Admin-Passw0rd')
    assert.equal((await call('/api/users', { cookie })).status, 200)
    await prisma.user.update({ where: { email: 'temp.admin@example.test' }, data: { role: 'agent' } })
    assert.equal((await call('/api/users', { cookie })).status, 403)
  })

  // חשבון שנמחק מאבד גישה מיד
  it('a deleted account loses access immediately', async () => {
    const admin = await loginAdmin()
    const created = await call('/api/users', { method: 'POST', cookie: admin, body: { name: 'Short Lived', email: 'short.lived@example.test', password: 'Short-Lived-Passw0rd' } })
    assert.equal(created.status, 201)
    const victim = await login('short.lived@example.test', 'Short-Lived-Passw0rd')
    assert.equal((await call('/api/tickets', { cookie: victim })).status, 200)
    assert.equal((await call(`/api/users/${created.body.user.id}`, { method: 'DELETE', cookie: admin })).status, 200)
    assert.equal((await call('/api/tickets', { cookie: victim })).status, 401)
    assert.equal(await prisma.session.count({ where: { userId: created.body.user.id } }), 0)
  })
})
