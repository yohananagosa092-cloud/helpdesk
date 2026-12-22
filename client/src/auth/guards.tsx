import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from './AuthContext'

// מסך המתנה קצר בזמן שבודקים אם יש התחברות
function Checking() {
  return <p className="text-slate-500">בודק התחברות...</p>
}

// עוטף מסך שדורש התחברות. בלי התחברות מעביר למסך הכניסה ושומר לאן רצו להגיע
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Checking />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <>{children}</>
}

// עוטף מסך למנהל בלבד. נציג רואה הודעה במקום המסך. השרת חוסם בנפרד עם 403
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Checking />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
        <h1 className="mb-1 font-bold">אין הרשאה</h1>
        <p>המסך הזה זמין למנהלים בלבד.</p>
      </div>
    )
  }
  return <>{children}</>
}
