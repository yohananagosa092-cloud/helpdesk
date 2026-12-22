import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button, Empty, ErrorBox, Loading, MockBadge } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, OUTBOX_LABEL } from '../lib/labels'

type Item = {
  id: number
  status: 'failed' | 'unknown'
  attempts: number
  lastError: string | null
  updatedAt: string
  message: { id: number; ticketId: number; toEmail: string; subject: string }
}

// תצוגת מנהל לתקלות בתור השליחה (מתכון E13): פריטים שנכשלו או שתוצאתם לא ידועה
export default function OutboxPage() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // טוען את הפריטים הבעייתיים
  const load = useCallback(() => {
    api<{ items: Item[] }>('/api/admin/outbox')
      .then((d) => { setItems(d.items); setError(null) })
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // החזרה לתור אחרי שהמנהל בדק שההודעה לא נמסרה
  async function requeue(id: number) {
    try {
      await api(`/api/admin/outbox/${id}/requeue`, { method: 'POST', body: '{}' })
      setNotice(`פריט ${id} הוחזר לתור`)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'הפעולה נכשלה')
    }
    load()
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-bold">תקלות בתור השליחה</h1>
        <MockBadge what="דוא״ל" />
      </div>
      <p className="text-sm text-slate-600">
        פריט בתוצאה "לא ידועה" לא נשלח שוב אוטומטית, כי ייתכן שכבר נמסר. החזירו אותו לתור רק אחרי בדיקה מול ספק הדואר.
      </p>
      {notice && <p role="status" className="rounded bg-slate-100 p-2 text-sm">{notice}</p>}
      {error ? (
        <ErrorBox message={error} onRetry={load} />
      ) : !items ? (
        <Loading />
      ) : items.length === 0 ? (
        <Empty>אין תקלות בתור</Empty>
      ) : (
        <table className="w-full rounded-lg border bg-white text-right text-sm">
          <thead className="bg-slate-100">
            <tr><th className="p-2">פריט</th><th className="p-2">פנייה</th><th className="p-2">נמען</th><th className="p-2">מצב</th><th className="p-2">ניסיונות</th><th className="p-2">עודכן</th><th className="p-2"></th></tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-t">
                <td className="p-2">{i.id}</td>
                <td className="p-2"><Link className="text-blue-700 hover:underline" to={`/tickets/${i.message.ticketId}`}>#{i.message.ticketId}</Link></td>
                <td className="p-2"><bdi dir="ltr">{i.message.toEmail}</bdi></td>
                <td className="p-2">{OUTBOX_LABEL[i.status]}</td>
                <td className="p-2">{i.attempts}</td>
                <td className="p-2">{formatDate(i.updatedAt)}</td>
                <td className="p-2"><Button variant="secondary" onClick={() => requeue(i.id)}>החזרה לתור</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
