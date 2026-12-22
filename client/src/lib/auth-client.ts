import { createAuthClient } from 'better-auth/react'

// לקוח Better Auth. פונה ל-/api/auth באותה כתובת של האתר, ו-Vite מעביר את הבקשה לשרת.
// ההתחברות נשמרת רק בעוגייה שהשרת קובע. לא שומרים סיסמה או token ב-localStorage
export const authClient = createAuthClient({
  baseURL: window.location.origin,
})
