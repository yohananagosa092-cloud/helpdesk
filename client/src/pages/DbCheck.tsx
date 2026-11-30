import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

type Ticket = {
  id: number
  title: string
  description: string
  status: string
  category: string
  createdAt: string
}

type DbCheckResult = {
  ok: boolean
  written: Ticket
  readBack: Ticket | null
  totalTickets: number
}

export default function DbCheck() {
  const [result, setResult] = useState<DbCheckResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function runCheck() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/db-check', { method: 'POST' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setResult((await res.json()) as DbCheckResult)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  // /db-check?run=1 runs the check once on load (handy for screenshots and demos).
  const [searchParams] = useSearchParams()
  const autoRan = useRef(false)
  useEffect(() => {
    if (searchParams.get('run') === '1' && !autoRan.current) {
      autoRan.current = true
      void runCheck()
    }
  }, [searchParams])

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">בדיקת חיבור למסד הנתונים</h2>
        <p className="mt-2 text-slate-600">
          לחיצה על הכפתור שומרת פנייה סינתטית ב־PostgreSQL דרך Prisma וקוראת
          אותה בחזרה.
        </p>
      </div>

      <button
        onClick={runCheck}
        disabled={loading}
        className="rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {loading ? 'בודק…' : 'שמור וקרא רשומת דוגמה'}
      </button>

      {error && <p className="text-red-700">שגיאה: {error}</p>}

      {result && (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="font-semibold text-green-700">
            הצליח: נשמרה ונקראה רשומה מספר {result.readBack?.id}. סך הכול
            פניות במסד: {result.totalTickets}
          </p>
          <pre className="mt-3 overflow-x-auto rounded bg-slate-100 p-3 text-left text-sm" dir="ltr">
            {JSON.stringify(result.readBack, null, 2)}
          </pre>
        </div>
      )}
    </section>
  )
}
