// בדיקות smoke לכניסה, session, יציאה והרשאות (מתכונים A08, A11, A22, A23)
// הרצה: npm run test:auth-smoke (השרת צריך לרוץ, ומשתמשי ה-seed צריכים להתקיים)
// קוראת את פרטי הכניסה מ-.env בלבד ולא מדפיסה אותם
import { readFileSync } from 'node:fs'
import { call, check, finish, requireServer } from './lib/check.js'
import { prisma } from '../src/db.js'

// קורא משתנה סביבה חובה בלי להדפיס את ערכו
function env(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`${name} is missing in .env`)
  return v
}

// כניסה עם דוא"ל וסיסמה. אפשר להוסיף שדות נוספים כדי לבדוק שהשרת מתעלם מהם (למשל role)
function signIn(email: string, password: string, extra: Record<string, unknown> = {}) {
  return call('/api/auth/sign-in/email', { method: 'POST', body: { email, password, ...extra } })
}

// מריץ את כל הבדיקות לפי הסדר
async function main() {
  await requireServer()
  const adminEmail = env('SEED_ADMIN_EMAIL')
  const agentEmail = env('SEED_AGENT_EMAIL')

  // --- בלי התחברות ---
  check('GET /api/me without cookie -> 401', (await call('/api/me')).status === 401)
  check('GET /api/users without cookie -> 401', (await call('/api/users')).status === 401)
  check('GET /api/db-status without cookie -> 401', (await call('/api/db-status')).status === 401)
  check('malformed session cookie -> 401', (await call('/api/me', { cookie: 'better-auth.session_token=broken' })).status === 401)

  // --- הרשמה ציבורית חסומה (A08) ---
  const probe = JSON.parse(readFileSync('scripts/signup-probe.json', 'utf8'))
  const signup = await call('/api/auth/sign-up/email', { method: 'POST', body: probe })
  const signupCode = (signup.body as { code?: string } | null)?.code
  check('public sign-up is rejected because sign-up is disabled', signup.status === 400 && /SIGN_?UP/i.test(signupCode ?? ''), `${signup.status} ${signupCode}`)
  const probeUsers = await prisma.user.count({ where: { email: probe.email } })
  check('no User was created for the probe address', probeUsers === 0, probeUsers)

  // --- מנהל ---
  check('wrong password -> 401', (await signIn(adminEmail, 'Wrong-Passw0rd-123')).status === 401)
  const admin = await signIn(adminEmail, env('SEED_ADMIN_PASSWORD'))
  check('admin sign-in -> 200 with session cookie', admin.status === 200 && admin.cookie.includes('session_token'), admin.status)
  const adminMe = await call('/api/me', { cookie: admin.cookie })
  const adminRole = (adminMe.body as { user?: { role?: string; id?: string } } | null)?.user
  check('admin /api/me -> role admin', adminMe.status === 200 && adminRole?.role === 'admin', adminRole?.role)
  const dbAdmin = await prisma.user.findUnique({ where: { email: adminEmail.toLowerCase() } })
  check('role in /api/me matches role in the database', dbAdmin?.role === adminRole?.role)
  const gs = await call('/api/auth/get-session', { cookie: admin.cookie })
  check('get-session returns the same user id', (gs.body as { user?: { id?: string } } | null)?.user?.id === adminRole?.id)
  check('admin GET /api/users -> 200', (await call('/api/users', { cookie: admin.cookie })).status === 200)
  const activeBefore = await prisma.session.count({ where: { userId: dbAdmin?.id, expiresAt: { gt: new Date() } } })
  check('a session row exists in the database after sign-in', activeBefore >= 1, activeBefore)

  // --- נציג, כולל ניסיון לשלוח role מזויף ---
  const agent = await signIn(agentEmail, env('SEED_AGENT_PASSWORD'), { role: 'admin' })
  check('agent sign-in (body with role:admin) -> 200', agent.status === 200, agent.status)
  const agentMe = await call('/api/me', { cookie: agent.cookie })
  check('agent stays agent', (agentMe.body as { user?: { role?: string } } | null)?.user?.role === 'agent')
  check('agent GET /api/users -> 403', (await call('/api/users', { cookie: agent.cookie })).status === 403)

  // --- הגנת Origin על פעולות כתיבה ---
  const foreign = await call('/api/auth/sign-in/email', {
    method: 'POST',
    origin: 'https://evil.example',
    body: { email: adminEmail, password: env('SEED_ADMIN_PASSWORD') },
  })
  check('sign-in from a foreign Origin is blocked', foreign.status === 403 && !foreign.cookie, foreign.status)
  check('API write from a foreign Origin -> 403', (await call('/api/users', { method: 'POST', cookie: admin.cookie, origin: 'https://evil.example', body: {} })).status === 403)
  check('API write without Origin -> 403', (await call('/api/users', { method: 'POST', cookie: admin.cookie, origin: null, body: {} })).status === 403)

  // --- יציאה מבטלת את ה-session במסד ---
  check('admin sign-out -> 200', (await call('/api/auth/sign-out', { method: 'POST', cookie: admin.cookie, body: {} })).status === 200)
  check('old admin cookie after sign-out -> 401', (await call('/api/me', { cookie: admin.cookie })).status === 401)
  const activeAfter = await prisma.session.count({ where: { userId: dbAdmin?.id, expiresAt: { gt: new Date() } } })
  check('the session row was removed from the database', activeAfter === activeBefore - 1, `${activeBefore} -> ${activeAfter}`)
  await call('/api/auth/sign-out', { method: 'POST', cookie: agent.cookie, body: {} })
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(async () => {
    finish()
    await prisma.$disconnect()
  })
