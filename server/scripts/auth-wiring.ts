// בדיקת חיבור האימות בלי דפדפן ובלי חשבון אמיתי (מתכון A07)
// הרצה: npm run test:auth-wiring (השרת צריך לרוץ)
import { call, check, finish, requireServer } from './lib/check.js'

// מריץ את כל הבדיקות לפי הסדר
async function main() {
  await requireServer()

  // get-session בלי עוגייה: הנתיב קיים (לא 404) ואין משתמש מחובר
  const s = await call('/api/auth/get-session')
  check('get-session route exists (not 404)', s.status !== 404, s.status)
  check('get-session without cookie returns no user', s.status === 200 && s.body === null, s.status)

  // ניסיון כניסה עם פרטים בדויים: השרת מגיע למסד ומחזיר כשל התחברות, לא 404/403/500
  const bad = await call('/api/auth/sign-in/email', {
    method: 'POST',
    body: { email: 'nobody@example.invalid', password: 'Not-A-Real-Passw0rd' },
  })
  check('fake sign-in is rejected as bad credentials (401)', bad.status === 401, bad.status)
  check('fake sign-in creates no session cookie', !bad.cookie.includes('session_token'))

  // נתיב לא קיים תחת /api/auth מחזיר 404, כדי לוודא שאנחנו מבחינים בין 404 לכשל התחברות
  const missing = await call('/api/auth/no-such-route')
  check('unknown auth route returns 404', missing.status === 404, missing.status)
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(finish)
