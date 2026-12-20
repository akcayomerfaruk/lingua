import { defineConfig } from '@playwright/test'

/** Runs against the Java backend with a disposable database. Needs Java 21 and Docker. */
export default defineConfig({
  testDir: './e2e-java', workers: 1, timeout: 60000,
  use: {baseURL: 'http://127.0.0.1:5179', channel: 'msedge', trace: 'retain-on-failure', actionTimeout: 10000},
  webServer: [
    {command: '.\\mvnw.cmd -q spring-boot:test-run', cwd: '../server', url: 'http://127.0.0.1:8022/actuator/health',
      env: {SERVER_PORT: '8022', GEMINI_API_KEY: '', AI_TEXT_MODEL: 'gemini-3.8-flash'}, reuseExistingServer: false, timeout: 180000},
    {command: 'npx vite --mode java --host 127.0.0.1 --port 5179 --strictPort', url: 'http://127.0.0.1:5179',
      env: {LINGUA_SERVER_URL: 'http://127.0.0.1:8022'}, reuseExistingServer: false, timeout: 60000},
  ],
})
