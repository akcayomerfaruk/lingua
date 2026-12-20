import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const javaServer = process.env.LINGUA_SERVER_URL ?? 'http://127.0.0.1:8020'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // The Java backend signs in with a cookie, so the browser must see it under the same address.
  server: mode === 'java' ? { proxy: { '/api': javaServer, '/actuator': javaServer } } : undefined,
}))
