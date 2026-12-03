import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// הגדרות Vite: תוסף React, תוסף Tailwind, ו-proxy שמעביר כל קריאה ל-/api לשרת Express
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      // כל בקשה שמתחילה ב-/api עוברת לשרת שרץ על פורט 3001
      '/api': 'http://localhost:3001',
    },
  },
})
