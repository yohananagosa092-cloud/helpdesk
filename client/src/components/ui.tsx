import type { ReactNode } from 'react'
import { STATUS_CLASS, STATUS_LABEL, type TicketStatus } from '../lib/labels'

// הודעת טעינה אחידה
export function Loading({ text = 'טוען...' }: { text?: string }) {
  return <p role="status" className="text-slate-500">{text}</p>
}

// הודעת שגיאה אחידה, עם כפתור "נסו שוב" אם יש
export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-red-700">
      <p>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 rounded border border-red-300 px-3 py-1 text-sm hover:bg-red-100">
          נסו שוב
        </button>
      )}
    </div>
  )
}

// מסך ריק אחיד
export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded border border-dashed bg-white p-6 text-center text-slate-500">{children}</p>
}

// תגית מצב פנייה בצבע
export function StatusBadge({ status }: { status: TicketStatus }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status]}</span>
}

// סימון בולט שהתוצאה היא מצב הדגמה (mock) ולא שירות אמיתי
export function MockBadge({ what }: { what: string }) {
  return (
    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800" title="מצב הדגמה: לא נשלח לשירות אמיתי">
      {what}: מצב הדגמה (mock)
    </span>
  )
}

// כפתור אחיד
export function Button({
  children,
  variant = 'primary',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-blue-700 text-white hover:bg-blue-800',
    secondary: 'border bg-white hover:bg-slate-100',
    danger: 'bg-red-700 text-white hover:bg-red-800',
  }
  return (
    <button {...props} className={`rounded px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${styles[variant]} ${props.className ?? ''}`}>
      {children}
    </button>
  )
}
