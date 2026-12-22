import { Link, Route, Routes, useNavigate } from 'react-router'
import { useAuth } from './auth/AuthContext'
import { RequireAdmin, RequireAuth } from './auth/guards'
import DashboardPage from './pages/DashboardPage'
import HealthPage from './pages/HealthPage'
import LoginPage from './pages/LoginPage'
import OutboxPage from './pages/OutboxPage'
import TicketDetailPage from './pages/TicketDetailPage'
import TicketsPage from './pages/TicketsPage'
import UsersPage from './pages/UsersPage'

// סרגל עליון: קישורים לפי התפקיד, שם המשתמש המחובר וכפתור יציאה
function NavBar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  // יציאה ומעבר למסך הכניסה
  async function onLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <nav className="flex items-center gap-4 border-b bg-white px-6 py-4">
      <Link to="/" className="font-bold">Helpdesk</Link>
      {user && <Link to="/" className="text-blue-700 hover:underline">לוח בקרה</Link>}
      {user && <Link to="/tickets" className="text-blue-700 hover:underline">פניות</Link>}
      {/* קישורי מנהל מוצגים רק למנהל. השרת חוסם נציג בכל מקרה */}
      {user?.role === 'admin' && <Link to="/users" className="text-blue-700 hover:underline">משתמשים</Link>}
      {user?.role === 'admin' && <Link to="/admin/outbox" className="text-blue-700 hover:underline">תקלות שליחה</Link>}
      {user && <Link to="/health" className="text-blue-700 hover:underline">בדיקת חיבור</Link>}
      <div className="ms-auto flex items-center gap-3 text-sm">
        {user ? (
          <>
            <span>
              {user.name} <span className="text-slate-500">({user.role === 'admin' ? 'מנהל' : 'נציג'})</span>
            </span>
            <button onClick={onLogout} className="rounded border px-3 py-1 hover:bg-slate-100">יציאה</button>
          </>
        ) : (
          <Link to="/login" className="text-blue-700 hover:underline">כניסה</Link>
        )}
      </div>
    </nav>
  )
}

// רכיב ראשי: סרגל ניווט והגדרת הנתיבים. כל מסך חוץ מהכניסה דורש התחברות
export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <NavBar />
      <main className="mx-auto max-w-5xl p-6">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<RequireAuth><DashboardPage /></RequireAuth>} />
          <Route path="/tickets" element={<RequireAuth><TicketsPage /></RequireAuth>} />
          <Route path="/tickets/:id" element={<RequireAuth><TicketDetailPage /></RequireAuth>} />
          <Route path="/admin/outbox" element={<RequireAdmin><OutboxPage /></RequireAdmin>} />
          <Route path="/health" element={<RequireAuth><HealthPage /></RequireAuth>} />
          <Route path="/users" element={<RequireAdmin><UsersPage /></RequireAdmin>} />
          <Route path="*" element={<p>הדף לא נמצא</p>} />
        </Routes>
      </main>
    </div>
  )
}
