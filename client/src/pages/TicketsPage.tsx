import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Empty, ErrorBox, Loading, StatusBadge } from '../components/ui'
import { api } from '../lib/api'
import { CATEGORIES, CATEGORY_LABEL, formatDate, STATUSES, STATUS_LABEL, type TicketCategory, type TicketStatus } from '../lib/labels'

type Row = { id: number; subject: string; requesterEmail: string; category: TicketCategory; status: TicketStatus; updatedAt: string }
type ListResponse = { items: Row[]; total: number; page: number; pageSize: number }

const PAGE_SIZE = 20

// רשימת פניות (מתכון E03). המסננים נשמרים בכתובת, כך שאפשר לשתף אותם ולחזור אליהם מהפרטים
export default function TicketsPage() {
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState<ListResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState(params.get('q') ?? '')
  const page = Number(params.get('page') ?? 1)

  // טוען את הרשימה לפי המסננים שבכתובת
  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    const query = new URLSearchParams(params)
    query.set('pageSize', String(PAGE_SIZE))
    api<ListResponse>(`/api/tickets?${query.toString()}`)
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [params])

  useEffect(() => {
    load()
  }, [load])

  // משנה מסנן אחד בכתובת וחוזר לעמוד הראשון
  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('page')
    setParams(next)
  }

  // שליחת החיפוש
  function onSearch(e: FormEvent) {
    e.preventDefault()
    setFilter('q', q.trim())
  }

  // מעבר עמוד
  function goToPage(p: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(p))
    setParams(next)
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const listUrl = `/tickets?${params.toString()}`

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">פניות</h1>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-white p-3">
        <label className="text-sm">
          <span className="mb-1 block">מצב</span>
          <select aria-label="מצב" value={params.get('status') ?? ''} onChange={(e) => setFilter('status', e.target.value)} className="rounded border px-2 py-1">
            <option value="">הכול</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block">קטגוריה</span>
          <select aria-label="קטגוריה" value={params.get('category') ?? ''} onChange={(e) => setFilter('category', e.target.value)} className="rounded border px-2 py-1">
            <option value="">הכול</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
            ))}
          </select>
        </label>
        <form onSubmit={onSearch} className="flex items-end gap-2 text-sm">
          <label>
            <span className="mb-1 block">חיפוש בנושא או בכתובת הפונה</span>
            <input aria-label="חיפוש" value={q} onChange={(e) => setQ(e.target.value)} className="rounded border px-2 py-1" />
          </label>
          <button type="submit" className="rounded border px-3 py-1 hover:bg-slate-100">חיפוש</button>
        </form>
        {params.toString() && (
          <button onClick={() => { setQ(''); setParams(new URLSearchParams()) }} className="text-sm text-blue-700 hover:underline">
            ניקוי מסננים
          </button>
        )}
      </div>

      {error ? (
        <ErrorBox message={error} onRetry={load} />
      ) : loading && !data ? (
        <Loading />
      ) : !data || data.items.length === 0 ? (
        <Empty>לא נמצאו פניות</Empty>
      ) : (
        <>
          <p className="text-sm text-slate-500" data-testid="tickets-total">נמצאו {data.total} פניות</p>
          <table className="w-full rounded-lg border bg-white text-right text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2">#</th>
                <th className="p-2">נושא</th>
                <th className="p-2">פונה</th>
                <th className="p-2">קטגוריה</th>
                <th className="p-2">מצב</th>
                <th className="p-2">עודכן</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((t) => (
                <tr key={t.id} className="border-t">
                  <td className="p-2">{t.id}</td>
                  <td className="p-2">
                    {/* שומרים את כתובת הרשימה, כדי לחזור אליה עם אותם מסננים */}
                    <Link to={`/tickets/${t.id}`} state={{ from: listUrl }} className="text-blue-700 hover:underline">
                      <bdi>{t.subject}</bdi>
                    </Link>
                  </td>
                  <td className="p-2"><bdi dir="ltr">{t.requesterEmail}</bdi></td>
                  <td className="p-2">{CATEGORY_LABEL[t.category]}</td>
                  <td className="p-2"><StatusBadge status={t.status} /></td>
                  <td className="p-2">{formatDate(t.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center gap-3 text-sm">
            <button disabled={page <= 1} onClick={() => goToPage(page - 1)} className="rounded border px-3 py-1 disabled:opacity-40">הקודם</button>
            <span>עמוד {data.page} מתוך {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => goToPage(page + 1)} className="rounded border px-3 py-1 disabled:opacity-40">הבא</button>
          </div>
        </>
      )}
    </section>
  )
}
