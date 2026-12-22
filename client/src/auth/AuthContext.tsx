import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, ApiError } from '../lib/api'
import { authClient } from '../lib/auth-client'

// המשתמש המחובר, כפי שהשרת מחזיר אותו מ-GET /api/me
export type StaffUser = { id: string; name: string; email: string; role: 'admin' | 'agent' }

type AuthState = {
  user: StaffUser | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

// מחזיק את המשתמש המחובר לכל האפליקציה. התפקיד מגיע תמיד מהשרת, לא מהדפדפן
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null)
  const [loading, setLoading] = useState(true)

  // שואל את השרת מי מחובר. 401 אומר שאין התחברות
  const refresh = useCallback(async () => {
    try {
      const data = await api<{ user: StaffUser }>('/api/me')
      setUser(data.user)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setUser(null)
      else throw err
    } finally {
      setLoading(false)
    }
  }, [])

  // בודקים התחברות פעם אחת כשהאפליקציה נטענת
  useEffect(() => {
    refresh().catch(() => setLoading(false))
  }, [refresh])

  // כשקריאה כלשהי מקבלת 401, המשתמש כבר לא מחובר: מאפסים, והשומר מעביר למסך הכניסה
  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  // כניסה בדוא"ל וסיסמה. השרת קובע עוגייה, ואז טוענים את פרטי המשתמש
  const login = useCallback(
    async (email: string, password: string) => {
      const { error } = await authClient.signIn.email({ email, password })
      if (error) throw new Error(error.status === 401 ? 'דוא"ל או סיסמה שגויים' : 'הכניסה נכשלה, נסו שוב')
      await refresh()
    },
    [refresh],
  )

  // יציאה: השרת מוחק את ה-session מהמסד, ואז מנקים את המשתמש במסך
  const logout = useCallback(async () => {
    await authClient.signOut()
    setUser(null)
  }, [])

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>
}

// מחזיר את מצב ההתחברות. לשימוש בכל רכיב שנמצא בתוך AuthProvider
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
