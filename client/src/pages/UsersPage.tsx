import { useEffect, useState } from 'react'
import { api } from '../lib/api'

// שורה ברשימת המשתמשים, כפי שהשרת מחזיר מ-GET /api/users
type UserRow = { id: string; name: string; email: string; role: 'admin' | 'agent'; createdAt: string }

// תרגום התפקיד לעברית לתצוגה
const ROLE_LABEL = { admin: 'מנהל', agent: 'נציג' } as const

// מסך משתמשים (למנהל בלבד). כרגע רק רשימה; יצירה, עריכה ומחיקה יתווספו בשלב ניהול המשתמשים
export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  // טוען את הרשימה מהשרת כשהמסך נפתח
  useEffect(() => {
    api<{ users: UserRow[] }>('/api/users')
      .then((d) => setUsers(d.users))
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">משתמשי צוות</h1>
      {error ? (
        <p role="alert" className="text-red-600">{error}</p>
      ) : !users ? (
        <p className="text-slate-500">טוען...</p>
      ) : users.length === 0 ? (
        <p className="text-slate-500">אין משתמשים.</p>
      ) : (
        <table className="w-full rounded-lg border bg-white text-right">
          <thead className="bg-slate-100 text-sm">
            <tr>
              <th className="p-2">שם</th>
              <th className="p-2">דוא"ל</th>
              <th className="p-2">תפקיד</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t">
                <td className="p-2">{u.name}</td>
                <td className="p-2" dir="ltr">{u.email}</td>
                <td className="p-2">{ROLE_LABEL[u.role]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
