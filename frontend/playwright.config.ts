import { defineConfig } from '@playwright/test'

/** Runs against the server with a disposable database. Needs Java 21 and Docker. */
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:5179',
    channel: 'msedge',
    trace: 'retain-on-failure',
    actionTimeout: 10000,
  },
  webServer: [
    {
      command: `${process.platform === 'win32' ? '.\\mvnw.cmd' : 'sh ./mvnw'} -q spring-boot:test-run`,
      cwd: '../backend',
      url: 'http://127.0.0.1:8022/actuator/health',
      env: { SERVER_PORT: '8022', GEMINI_API_KEY: '', AI_TEXT_MODEL: 'gemini-3.8-flash' },
      reuseExistingServer: false,
      timeout: 180000,
    },
    {
      command: 'npx vite --port 5179',
      url: 'http://127.0.0.1:5179',
      env: { VOCAFOLIO_SERVER_URL: 'http://127.0.0.1:8022' },
      reuseExistingServer: false,
      timeout: 60000,
    },
  ],
})
