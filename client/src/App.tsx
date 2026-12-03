import { Link, Route, Routes } from 'react-router'
import HomePage from './pages/HomePage'
import HealthPage from './pages/HealthPage'

// רכיב ראשי: סרגל ניווט עליון והגדרת הנתיבים (routes) של האפליקציה
export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <nav className="flex gap-4 border-b bg-white px-6 py-4">
        <Link to="/" className="font-bold">Helpdesk</Link>
        <Link to="/health" className="text-blue-700 hover:underline">בדיקת חיבור</Link>
      </nav>
      <main className="mx-auto max-w-2xl p-6">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/health" element={<HealthPage />} />
        </Routes>
      </main>
    </div>
  )
}
