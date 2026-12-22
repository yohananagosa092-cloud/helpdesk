import { Link, Route, Routes, useNavigate } from 'react-router'
import { useAuth } from './auth/AuthContext'
import { RequireAdmin, RequireAuth } from './auth/guards'
import HomePage from './pages/HomePage'
import HealthPage from './pages/HealthPage'
import LoginPage from './pages/LoginPage'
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
      {user && <Link to="/health" className="text-blue-700 hover:underline">בדיקת חיבור</Link>}
      {/* קישור המשתמשים מוצג רק למנהל. השרת חוסם נציג בכל מקרה */}
      {user?.role === 'admin' && <Link to="/users" className="text-blue-700 hover:underline">משתמשים</Link>}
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
      <main className="mx-auto max-w-4xl p-6">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<RequireAuth><HomePage /></RequireAuth>} />
          <Route path="/health" element={<RequireAuth><HealthPage /></RequireAuth>} />
          <Route path="/users" element={<RequireAdmin><UsersPage /></RequireAdmin>} />
        </Routes>
      </main>
    </div>
  )
}
