import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Calls from the client to /api/* are forwarded to the Express server,
    // so the browser never hits a cross-origin URL during development.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
