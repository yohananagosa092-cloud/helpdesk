import { useEffect, useState } from 'react'

// הצורה של התשובה מ-GET /api/health
type HealthResponse = { status: string; uptimeSeconds: number }

// מסך בדיקת חיבור: מראה אם השרת עונה. בשלב הבא נוסיף כאן גם בדיקת מסד נתונים
export default function HealthPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  // בודקים את מצב השרת כשהמסך נטען
  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<HealthResponse>
      })
      .then(setHealth)
      .catch((err: Error) => setError(err.message))
  }, [])

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">בדיקת חיבור</h1>
      <div className="rounded-lg border bg-white p-4">
        <p>
          שרת:{' '}
          {error ? (
            <span className="text-red-600">לא זמין ({error})</span>
          ) : health ? (
            <span className="text-green-700">{health.status} (פועל {health.uptimeSeconds} שניות)</span>
          ) : (
            'בודק...'
          )}
        </p>
      </div>
    </section>
  )
}
