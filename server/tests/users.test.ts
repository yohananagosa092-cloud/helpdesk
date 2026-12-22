// ניהול משתמשים (מתכונים A24, A25, בדיקת קבלה 3)
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { resetTestData } from '../scripts/lib/test-support.js'
import { ensureStaffAccount } from '../src/services/accounts.js'
import { call, cfg, inbound, login, loginAdmin, prisma } from './helpers.js'

// בדיקות ניהול המשתמשים
describe('user management', () => {
  let admin = ''
  before(async () => {
    await resetTestData(prisma)
    admin = await loginAdmin()
  })
  after(() => prisma.$disconnect())

  // מנהל יוצר נציג באופן אטומי, והנציג החדש מצליח להיכנס
  it('admin creates an agent atomically, the role is agent and the new agent can sign in', async () => {
    const r = await call('/api/users', { method: 'POST', cookie: admin, body: { name: 'נציגה חדשה', email: 'New.Agent@Example.test', password: 'New-Agent-Passw0rd' } })
    assert.equal(r.status, 201)
    assert.equal(r.body.user.role, 'agent')
    assert.equal(r.body.user.email, 'new.agent@example.test')
    assert.equal(r.body.user.password, undefined)
    const accounts = await prisma.account.findMany({ where: { userId: r.body.user.id } })
    assert.equal(accounts.length, 1)
    assert.equal(accounts[0].providerId, 'credential')
    assert.notEqual(accounts[0].password, 'New-Agent-Passw0rd')
    const cookie = await login('new.agent@example.test', 'New-Agent-Passw0rd')
    assert.equal((await call('/api/me', { cookie })).body.user.role, 'agent')
  })

  // אימייל כפול נדחה ב-409 בלי רשומה חלקית
  it('a duplicate email is rejected with 409 and leaves no partial record', async () => {
    const users = await prisma.user.count()
    const accounts = await prisma.account.count()
    const r = await call('/api/users', { method: 'POST', cookie: admin, body: { name: 'Dup', email: 'new.agent@example.test', password: 'Another-Passw0rd' } })
    assert.equal(r.status, 409)
    assert.equal(await prisma.user.count(), users)
    assert.equal(await prisma.account.count(), accounts)
  })

  // קלט לא תקין נדחה ב-400
  it('invalid input is rejected with 400 (short password, bad email, missing name)', async () => {
    for (const body of [
      { name: 'x', email: 'a@example.test', password: 'short' },
      { name: 'x', email: 'not-an-email', password: 'Long-Enough-1' },
      { email: 'b@example.test', password: 'Long-Enough-1' },
    ]) {
      assert.equal((await call('/api/users', { method: 'POST', cookie: admin, body })).status, 400, JSON.stringify(body))
    }
  })

  // מנהל עורך שם ודוא"ל; אימייל כפול מקבל 409
  it('admin edits name and email; email change resets emailVerified; duplicate email is 409', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'new.agent@example.test' } })
    const r = await call(`/api/users/${user.id}`, { method: 'PATCH', cookie: admin, body: { name: 'שם מעודכן', email: 'renamed.agent@example.test' } })
    assert.equal(r.status, 200)
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } })
    assert.equal(after.name, 'שם מעודכן')
    assert.equal(after.emailVerified, false)
    assert.equal((await call(`/api/users/${user.id}`, { method: 'PATCH', cookie: admin, body: { email: cfg.admin.email } })).status, 409)
    assert.equal((await call('/api/users/does-not-exist', { method: 'PATCH', cookie: admin, body: { name: 'x' } })).status, 404)
  })

  // מנהל לא יכול למחוק את עצמו
  it('an admin cannot delete their own account', async () => {
    const me = await call('/api/me', { cookie: admin })
    const r = await call(`/api/users/${me.body.user.id}`, { method: 'DELETE', cookie: admin })
    assert.equal(r.status, 409)
    assert.equal(r.body.error, 'CANNOT_DELETE_SELF')
  })

  // נציג עם היסטוריית פניות לא נמחק, וההיסטוריה נשמרת
  it('an agent with ticket history cannot be deleted, and the history stays', async () => {
    const agent = await prisma.user.findUniqueOrThrow({ where: { email: 'renamed.agent@example.test' } })
    const cookie = await login('renamed.agent@example.test', 'New-Agent-Passw0rd')
    const t = await inbound('course-question.json')
    assert.equal((await call(`/api/tickets/${t.ticketId}/status`, { method: 'PATCH', cookie, body: { status: 'resolved', version: 1 } })).status, 200)
    const r = await call(`/api/users/${agent.id}`, { method: 'DELETE', cookie: admin })
    assert.equal(r.status, 409)
    assert.equal(r.body.error, 'USER_HAS_HISTORY')
    assert.equal(await prisma.auditEvent.count({ where: { actorUserId: agent.id } }), 1)
    assert.ok(await prisma.user.findUnique({ where: { id: agent.id } }))
  })

  // שני מנהלים שמוחקים זה את זה במקביל לא מוחקים את המנהל האחרון
  it('two admins deleting each other at the same time cannot remove the last admin', async () => {
    await ensureStaffAccount(prisma, { name: 'Second Admin', email: 'second.admin@example.test', password: 'Second-Admin-Passw0rd', role: 'admin' })
    const second = await login('second.admin@example.test', 'Second-Admin-Passw0rd')
    const firstId = (await call('/api/me', { cookie: admin })).body.user.id
    const secondId = (await call('/api/me', { cookie: second })).body.user.id
    const [a, b] = await Promise.all([
      call(`/api/users/${secondId}`, { method: 'DELETE', cookie: admin }),
      call(`/api/users/${firstId}`, { method: 'DELETE', cookie: second }),
    ])
    // אחת המחיקות מצליחה. השנייה נחסמת: 409 (מנהל אחרון), או 401 אם המבצע שלה כבר נמחק לפני שהבקשה נבדקה
    const statuses = [a.status, b.status].sort()
    assert.equal(statuses[0], 200, JSON.stringify([a.body, b.body]))
    assert.ok([401, 409].includes(statuses[1]), JSON.stringify([a.body, b.body]))
    assert.equal(await prisma.user.count({ where: { role: 'admin' } }), 1)
  })
})
