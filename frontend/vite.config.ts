import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const server = process.env.VOCAFOLIO_SERVER_URL ?? 'http://127.0.0.1:8020'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // The server signs in with a cookie, so the browser must see it under the same address.
    proxy: { '/api': server, '/actuator': server },
  },
  // The built app, as it is used every day; the other settings are those of `server`.
  preview: { port: 5173 },
})
