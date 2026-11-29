import { useEffect, useState } from 'react'

type Health = { status: string; service: string; time: string }

export default function Home() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<Health>
      })
      .then(setHealth)
      .catch((err: Error) => setError(err.message))
  }, [])

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">ברוכים הבאים</h2>
        <p className="mt-2 text-slate-600">
          זהו שלב 1 של מערכת ניהול פניות התמיכה: לקוח, שרת ומסד נתונים
          מחוברים ופועלים.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h3 className="font-semibold">קריאה לשרת: GET /api/health</h3>
        {health && (
          <p className="mt-2 text-green-700">
            השרת ענה: {health.status} ({health.service}) בשעה{' '}
            {new Date(health.time).toLocaleTimeString('he-IL')}
          </p>
        )}
        {error && <p className="mt-2 text-red-700">שגיאה: {error}</p>}
        {!health && !error && <p className="mt-2 text-slate-500">טוען…</p>}
      </div>
    </section>
  )
}
