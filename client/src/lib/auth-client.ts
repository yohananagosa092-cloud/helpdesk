import { createAuthClient } from 'better-auth/react'
import { inferAdditionalFields } from 'better-auth/client/plugins'

// לקוח Better Auth. פונה ל-/api/auth באותה כתובת של האתר, ו-Vite מעביר את הבקשה לשרת.
// ההתחברות נשמרת רק בעוגייה שהשרת קובע. לא שומרים סיסמה או token ב-localStorage
export const authClient = createAuthClient({
  baseURL: window.location.origin,
  // מתכון A20: הטיפוס של session מכיר את השדה role שהשרת מוסיף. זה טיפוס בלבד, לא הרשאה
  plugins: [inferAdditionalFields({ user: { role: { type: 'string' } } })],
})
