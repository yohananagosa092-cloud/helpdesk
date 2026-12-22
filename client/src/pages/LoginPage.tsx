import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'

// כללי הטופס (מתכון A13): דוא"ל תקין וסיסמה לא ריקה. לא כופים כאן חוזק סיסמה,
// כדי לא לחסום חשבון קיים. השרת בודק את הסיסמה עצמה
const loginSchema = z.object({
  email: z.email('כתובת דוא"ל לא תקינה'),
  password: z.string().min(1, 'צריך להזין סיסמה'),
})
type LoginForm = z.infer<typeof loginSchema>

// מחלקות לשדה קלט: מסגרת אדומה כשיש שגיאה
function inputClass(hasError: boolean) {
  return `w-full rounded border px-3 py-2 ${hasError ? 'border-red-500' : ''}`
}

// מסך כניסה לצוות (מנהלים ונציגים). אין כאן הרשמה: חשבונות נוצרים רק על ידי מנהל
export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // שגיאת שרת (פרטים שגויים) נשמרת בנפרד משגיאות השדות
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) })

  // לאן לחזור אחרי הכניסה: המסך שביקשו קודם, או מסך הבית
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  // משתמש שכבר מחובר לא צריך את מסך הכניסה
  if (user) return <Navigate to={from} replace />

  // שליחה אחרי שהטופס עבר ולידציה: מנסה להיכנס, ובשגיאה מנקה רק את הסיסמה
  async function onSubmit(values: LoginForm) {
    setServerError(null)
    try {
      await login(values.email.trim(), values.password)
      navigate(from, { replace: true })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'הכניסה נכשלה')
      resetField('password')
    }
  }

  return (
    <section className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-bold">כניסה לצוות התמיכה</h1>
      {/* noValidate: הוולידציה של Zod מציגה את ההודעות, ולא ההודעות המובנות של הדפדפן */}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3 rounded-lg border bg-white p-4">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium">דוא"ל</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            dir="ltr"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined}
            className={inputClass(!!errors.email)}
            {...register('email')}
          />
          {errors.email && <p id="email-error" className="mt-1 text-sm text-red-600">{errors.email.message}</p>}
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-medium">סיסמה</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            dir="ltr"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined}
            className={inputClass(!!errors.password)}
            {...register('password')}
          />
          {errors.password && <p id="password-error" className="mt-1 text-sm text-red-600">{errors.password.message}</p>}
        </div>
        {serverError && (
          <p role="alert" className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">
            {serverError}
          </p>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded bg-blue-700 px-4 py-2 font-medium text-white disabled:opacity-60"
        >
          {isSubmitting ? 'נכנס...' : 'כניסה'}
        </button>
      </form>
      <p className="text-sm text-slate-500">אין הרשמה עצמית. חשבון חדש נפתח על ידי מנהל המערכת.</p>
    </section>
  )
}
