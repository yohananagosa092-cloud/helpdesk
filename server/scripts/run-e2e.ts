// מריץ את בדיקת הדפדפן (Playwright) מול סביבה מבודדת (מתכונים E14, E14a).
// הרצה: npm run test:e2e
// שלבים: בדיקת יעד, הכנת מסד הבדיקות, הפעלת API (3101) ולקוח (5174), הרצת Playwright, וסגירת התהליכים ב-finally.
// את ה-worker מפעילה הבדיקה עצמה, כי תרחיש ההתאוששות צריך לעצור ולהפעיל אותו מחדש.
import { resolve } from 'node:path'
import { assertTestTarget, paths, prepareTestDatabase, runToEnd, serviceEnv, startApi, startClient, stopAll, testConfig } from './lib/test-support.js'

// מפעיל את הסביבה ואת Playwright, ומחזיר את קוד היציאה שלו
async function main() {
  const cfg = testConfig()
  assertTestTarget(cfg)
  await prepareTestDatabase()
  let code = 1
  try {
    await startApi(cfg)
    await startClient(cfg)
    const cli = resolve(paths.SERVER_DIR, 'node_modules/@playwright/test/cli.js')
    code = await runToEnd([cli, 'test', ...process.argv.slice(2)], {
      ...serviceEnv(cfg),
      E2E_BASE_URL: cfg.clientOrigin,
      API_URL: cfg.apiUrl,
      TEST_ORIGIN: cfg.clientOrigin,
    })
  } finally {
    await stopAll()
  }
  if (code !== 0) console.error('E2E failed. Report: server/playwright-report/index.html, traces: server/test-results/e2e-artifacts')
  process.exitCode = code
}

main().catch(async (err) => {
  console.error('e2e run failed:', err instanceof Error ? err.message : err)
  await stopAll()
  process.exitCode = 1
})
