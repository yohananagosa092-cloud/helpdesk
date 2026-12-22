import { useCallback, useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '../auth/AuthContext'
import { Button, Empty, ErrorBox, Loading } from '../components/ui'
import { api } from '../lib/api'

type UserRow = { id: string; name: string; email: string; role: 'admin' | 'agent'; createdAt: string }
const ROLE_LABEL = { admin: 'מנהל', agent: 'נציג' } as const

// טופס יצירת נציג (מתכון A24). אין כאן שדה תפקיד: השרת קובע agent
const createSchema = z.object({
  name: z.string().trim().min(1, 'חסר שם'),
  email: z.email('כתובת דוא"ל לא תקינה'),
  password: z.string().min(8, 'סיסמה של 8 תווים לפחות'),
})
type CreateForm = z.infer<typeof createSchema>

// טופס יצירת נציג חדש
function CreateAgentForm({ onCreated }: { onCreated: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<CreateForm>({ resolver: zodResolver(createSchema) })

  // שליחת הטופס לשרת
  async function onSubmit(values: CreateForm) {
    setServerError(null)
    try {
      await api('/api/users', { method: 'POST', body: JSON.stringify(values) })
      reset()
      onCreated()
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'היצירה נכשלה')
    }
  }

  const field = (name: keyof CreateForm, label: string, type = 'text', dir: 'ltr' | 'auto' = 'auto') => (
    <label className="text-sm">
      <span className="mb-1 block">{label}</span>
      <input type={type} dir={dir} aria-label={label} aria-invalid={!!errors[name]} autoComplete="off" className={`rounded border px-2 py-1 ${errors[name] ? 'border-red-500' : ''}`} {...register(name)} />
      {errors[name] && <span className="mt-1 block text-xs text-red-600">{errors[name]?.message}</span>}
    </label>
  )

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-wrap items-start gap-3 rounded-lg border bg-white p-3">
      {field('name', 'שם')}
      {field('email', 'דוא"ל', 'email', 'ltr')}
      {field('password', 'סיסמה ראשונית', 'password', 'ltr')}
      <Button type="submit" disabled={isSubmitting} className="mt-5">יצירת נציג</Button>
      {serverError && <p role="alert" className="w-full text-sm text-red-700">{serverError}</p>}
    </form>
  )
}

// שורה ברשימה, עם עריכת שם ודוא"ל ומחיקה בשני שלבים (אישור בתוך השורה)
function UserRowView({ user, isMe, onChanged }: { user: UserRow; isMe: boolean; onChanged: (msg: string, error?: boolean) => void }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // שמירת עריכה
  async function save() {
    try {
      await api(`/api/users/${user.id}`, { method: 'PATCH', body: JSON.stringify({ name, email }) })
      setEditing(false)
      onChanged('המשתמש עודכן')
    } catch (err) {
      onChanged(err instanceof Error ? err.message : 'העדכון נכשל', true)
    }
  }

  // מחיקה אחרי אישור
  async function remove() {
    try {
      await api(`/api/users/${user.id}`, { method: 'DELETE' })
      onChanged('המשתמש נמחק')
    } catch (err) {
      setConfirmDelete(false)
      onChanged(err instanceof Error ? err.message : 'המחיקה נכשלה', true)
    }
  }

  return (
    <tr className="border-t" data-testid={`user-${user.email}`}>
      <td className="p-2">{editing ? <input aria-label="שם" value={name} onChange={(e) => setName(e.target.value)} className="rounded border px-2 py-1" /> : user.name}</td>
      <td className="p-2">{editing ? <input aria-label="דוא״ל" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded border px-2 py-1" /> : <bdi dir="ltr">{user.email}</bdi>}</td>
      <td className="p-2">{ROLE_LABEL[user.role]}{isMe && ' (את/ה)'}</td>
      <td className="space-x-2 space-x-reverse p-2">
        {editing ? (
          <>
            <Button onClick={save}>שמירה</Button>
            <Button variant="secondary" onClick={() => { setEditing(false); setName(user.name); setEmail(user.email) }}>ביטול</Button>
          </>
        ) : confirmDelete ? (
          <>
            <Button variant="danger" onClick={remove}>אישור מחיקה</Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>ביטול</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setEditing(true)}>עריכה</Button>
            {!isMe && <Button variant="secondary" onClick={() => setConfirmDelete(true)}>מחיקה</Button>}
          </>
        )}
      </td>
    </tr>
  )
}

// מסך משתמשים (למנהל בלבד): רשימה, יצירת נציג, עריכה ומחיקה מבוקרת
export default function UsersPage() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState<UserRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)

  // טוען את הרשימה מהשרת
  const load = useCallback(() => {
    api<{ users: UserRow[] }>('/api/users')
      .then((d) => { setUsers(d.users); setError(null) })
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">משתמשי צוות</h1>
      <CreateAgentForm onCreated={() => { setNotice({ text: 'הנציג נוצר ויכול להיכנס עם הסיסמה הראשונית' }); load() }} />
      {notice && <p role={notice.error ? 'alert' : 'status'} className={`rounded p-2 text-sm ${notice.error ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800'}`}>{notice.text}</p>}
      {error ? (
        <ErrorBox message={error} onRetry={load} />
      ) : !users ? (
        <Loading />
      ) : users.length === 0 ? (
        <Empty>אין משתמשים</Empty>
      ) : (
        <table className="w-full rounded-lg border bg-white text-right text-sm">
          <thead className="bg-slate-100">
            <tr><th className="p-2">שם</th><th className="p-2">דוא"ל</th><th className="p-2">תפקיד</th><th className="p-2">פעולות</th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <UserRowView key={u.id} user={u} isMe={u.id === me?.id} onChanged={(text, isError) => { setNotice({ text, error: isError }); load() }} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
