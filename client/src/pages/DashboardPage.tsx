import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Empty, ErrorBox, Loading } from '../components/ui'
import { api } from '../lib/api'
import { CATEGORIES, CATEGORY_LABEL, formatDate, STATUSES, STATUS_LABEL, type TicketCategory, type TicketStatus } from '../lib/labels'

// התשובה של GET /api/dashboard
type Dashboard = {
  total: number
  byStatus: Record<TicketStatus, number>
  byCategory: Record<TicketCategory, number>
  recentOpen: { id: number; subject: string; requesterEmail: string; category: TicketCategory; updatedAt: string }[]
  generatedAt: string
}

// כרטיס ספירה שמוביל לרשימה המסוננת המתאימה
function CountCard({ label, value, to }: { label: string; value: number; to: string }) {
  return (
    <Link to={to} className="block rounded-lg border bg-white p-4 hover:border-blue-400 hover:shadow-sm" data-testid={`card-${to}`}>
      <div className="text-sm text-slate-500">{label}</div>
      <div className="text-3xl font-bold">{value}</div>
    </Link>
  )
}

// לוח בקרה (מתכון E06): ספירות מהמסד לפי מצב וקטגוריה, ופניות פתוחות שעודכנו לאחרונה
export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState<string | null>(null)

  // טוען את הנתונים מהשרת
  const load = useCallback(() => {
    setError(null)
    api<Dashboard>('/api/dashboard')
      .then(setData)
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (error) return <ErrorBox message={error} onRetry={load} />
  if (!data) return <Loading />

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">לוח בקרה</h1>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span>עודכן: {formatDate(data.generatedAt)}</span>
          <button onClick={load} className="rounded border px-2 py-1 hover:bg-slate-100">רענון</button>
        </div>
      </div>

      <div>
        <h2 className="mb-2 font-semibold">לפי מצב (סה"כ {data.total})</h2>
        <div className="grid grid-cols-3 gap-3">
          {STATUSES.map((s) => (
            <CountCard key={s} label={STATUS_LABEL[s]} value={data.byStatus[s]} to={`/tickets?status=${s}`} />
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-2 font-semibold">לפי קטגוריה</h2>
        <div className="grid grid-cols-3 gap-3">
          {CATEGORIES.map((c) => (
            <CountCard key={c} label={CATEGORY_LABEL[c]} value={data.byCategory[c]} to={`/tickets?category=${c}`} />
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-2 font-semibold">פניות פתוחות שעודכנו לאחרונה</h2>
        {data.recentOpen.length === 0 ? (
          <Empty>אין פניות פתוחות</Empty>
        ) : (
          <ul className="divide-y rounded-lg border bg-white">
            {data.recentOpen.map((t) => (
              <li key={t.id} className="flex items-center justify-between p-3">
                <Link to={`/tickets/${t.id}`} className="font-medium text-blue-700 hover:underline">
                  #{t.id} {t.subject}
                </Link>
                <span className="text-sm text-slate-500">
                  <bdi dir="ltr">{t.requesterEmail}</bdi> · {formatDate(t.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
