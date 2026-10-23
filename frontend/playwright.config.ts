import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './e2e', workers: 1, timeout: 60000,
  use: {baseURL: 'http://127.0.0.1:5178', channel: 'msedge', trace: 'retain-on-failure'},
  webServer: [
    {command: '..\\backend\\.venv\\Scripts\\python.exe -X utf8 ../scripts/reliability_server.py', url: 'http://127.0.0.1:8012/health', reuseExistingServer: false, timeout: 60000},
    {command: 'npm run dev -- --host 127.0.0.1 --port 5178 --strictPort', url: 'http://127.0.0.1:5178', env: {VITE_API_URL: 'http://127.0.0.1:8012'}, reuseExistingServer: false, timeout: 60000},
  ],
})
