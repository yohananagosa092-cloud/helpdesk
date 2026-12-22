import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// הגדרות Vite: תוסף React, תוסף Tailwind, ו-proxy שמעביר כל קריאה ל-/api לשרת Express
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      // כל בקשה שמתחילה ב-/api עוברת לשרת. ברירת מחדל: שרת הפיתוח בפורט 3001.
      // בבדיקות מבודדות מעבירים VITE_API_PROXY כדי לפנות לשרת הבדיקות ולא לשרת הפיתוח
      '/api': process.env.VITE_API_PROXY ?? 'http://localhost:3001',
    },
  },
})
