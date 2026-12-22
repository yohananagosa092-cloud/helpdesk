// הגדרות Playwright לבדיקת הדפדפן (מתכונים E14, E14a).
// לא מריצים ישירות: npm run test:e2e מכין מסד בדיקות, מפעיל API ולקוח מבודדים ואז קורא ל-Playwright
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  // תרחיש אחד רציף על מסד משותף: בלי מקביליות ובלי ניסיון חוזר שמסתיר כשל
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: 'test-results/e2e-artifacts',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'test-results/e2e-junit.xml' }],
  ],
  use: {
    baseURL: process.env.E2E_BASE_URL,
    // בכשל שומרים trace, צילום מסך ווידאו, כדי לראות מה קרה
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    locale: 'he-IL',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
