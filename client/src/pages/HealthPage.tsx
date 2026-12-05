import { useEffect, useState } from 'react'

// הצורה של התשובה מ-GET /api/health
type HealthResponse = { status: string; uptimeSeconds: number }

// הצורה של התשובה מ-GET /api/db-status (בדיקת המסד דרך Prisma)
type DbStatusResponse = {
  database: string
  ticketCount: number
  latestTicket: { id: number; subject: string; status: string; category: string; createdAt: string } | null
}

// פונקציית עזר: מביאה JSON מהשרת וזורקת שגיאה אם התשובה לא תקינה
async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<T>
}

// מסך בדיקת חיבור: מראה אם השרת עונה ואם השרת מצליח לקרוא מהמסד דרך Prisma
export default function HealthPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [db, setDb] = useState<DbStatusResponse | null>(null)
  const [dbError, setDbError] = useState<string | null>(null)

  // בודקים את השרת ואת המסד כשהמסך נטען
  useEffect(() => {
    getJson<HealthResponse>('/api/health').then(setHealth).catch((e: Error) => setServerError(e.message))
    getJson<DbStatusResponse>('/api/db-status').then(setDb).catch((e: Error) => setDbError(e.message))
  }, [])

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">בדיקת חיבור</h1>

      <div className="rounded-lg border bg-white p-4">
        <h2 className="mb-1 font-semibold">שרת</h2>
        {serverError ? (
          <p className="text-red-600">לא זמין ({serverError})</p>
        ) : health ? (
          <p className="text-green-700">{health.status}, פועל {health.uptimeSeconds} שניות</p>
        ) : (
          <p className="text-slate-500">בודק...</p>
        )}
      </div>

      <div className="rounded-lg border bg-white p-4">
        <h2 className="mb-1 font-semibold">מסד נתונים (PostgreSQL דרך Prisma)</h2>
        {dbError ? (
          <p className="text-red-600">לא זמין ({dbError})</p>
        ) : db ? (
          <div className="space-y-1">
            <p className="text-green-700">מחובר. מספר פניות במסד: {db.ticketCount}</p>
            {db.latestTicket && (
              <p className="text-sm text-slate-600" dir="ltr">
                #{db.latestTicket.id} {db.latestTicket.subject} [{db.latestTicket.status}, {db.latestTicket.category}]
              </p>
            )}
          </div>
        ) : (
          <p className="text-slate-500">בודק...</p>
        )}
      </div>
    </section>
  )
}
