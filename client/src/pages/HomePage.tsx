import { useEffect, useState } from 'react'

// הצורה של התשובה שהשרת מחזיר מ-GET /api/hello
type HelloResponse = { message: string; time: string }

// מסך פתיחה: קורא לשרת פעם אחת בטעינה ומציג את התשובה שלו
export default function HomePage() {
  const [data, setData] = useState<HelloResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  // קריאה לשרת כשהמסך נטען. אם השרת לא פועל, מציגים הודעת שגיאה
  useEffect(() => {
    fetch('/api/hello')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<HelloResponse>
      })
      .then(setData)
      .catch((err: Error) => setError(err.message))
  }, [])

  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold">מערכת לניהול פניות תמיכה</h1>
      <p className="text-slate-600">שלב 1: הקמת תשתית. לקוח React, שרת Express ומסד PostgreSQL.</p>
      <div className="rounded-lg border bg-white p-4">
        <h2 className="mb-2 font-semibold">תשובה מהשרת:</h2>
        {error && <p className="text-red-600">השרת לא זמין: {error}</p>}
        {!error && !data && <p className="text-slate-500">טוען...</p>}
        {data && (
          <p>
            {data.message} <span className="text-sm text-slate-500">({data.time})</span>
          </p>
        )}
      </div>
    </section>
  )
}
