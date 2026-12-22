import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'

// מסך כניסה לצוות (מנהלים ונציגים). אין כאן הרשמה: חשבונות נוצרים רק על ידי מנהל
export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // לאן לחזור אחרי הכניסה: המסך שביקשו קודם, או מסך הבית
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  // משתמש שכבר מחובר לא צריך את מסך הכניסה
  if (user) return <Navigate to={from} replace />

  // שליחת הטופס: מנסה להיכנס, ובשגיאה מציג הודעה ומשאיר את הדוא"ל בשדה
  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(email.trim(), password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הכניסה נכשלה')
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-bold">כניסה לצוות התמיכה</h1>
      <form onSubmit={onSubmit} className="space-y-3 rounded-lg border bg-white p-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">דוא"ל</span>
          <input
            type="email"
            required
            autoComplete="username"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">סיסמה</span>
          <input
            type="password"
            required
            autoComplete="current-password"
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded bg-blue-700 px-4 py-2 font-medium text-white disabled:opacity-60"
        >
          {busy ? 'נכנס...' : 'כניסה'}
        </button>
      </form>
      <p className="text-sm text-slate-500">אין הרשמה עצמית. חשבון חדש נפתח על ידי מנהל המערכת.</p>
    </section>
  )
}
