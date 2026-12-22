// מריץ את בדיקות האינטגרציה מול שרת API ומסד בדיקות מבודדים (מתכונים T02, A26).
// הרצה: npm run test:integration          -> כל הקבצים ב-tests/
//        npm run test:authorization        -> רק tests/authorization.test.ts
// שלבים: בדיקת יעד, הכנת המסד, הפעלת API בפורט הבדיקות, הרצת node:test, וסגירת התהליכים ב-finally
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { assertTestTarget, paths, prepareTestDatabase, runToEnd, serviceEnv, startApi, stopAll, testConfig } from './lib/test-support.js'

// מפעיל את הסביבה ומריץ את קובצי הבדיקה שהתקבלו (או את כולם)
async function main() {
  const cfg = testConfig()
  assertTestTarget(cfg)
  await prepareTestDatabase()
  mkdirSync(resolve(paths.SERVER_DIR, 'test-results'), { recursive: true })
  let code = 1
  try {
    await startApi(cfg)
    const files = process.argv.slice(2)
    const targets = files.length ? files : ['tests/*.test.ts']
    code = await runToEnd(
      [
        '--import', 'tsx',
        '--test', '--test-concurrency=1',
        '--test-reporter=spec', '--test-reporter-destination=stdout',
        '--test-reporter=junit', '--test-reporter-destination=test-results/integration-junit.xml',
        ...targets,
      ],
      { ...serviceEnv(cfg), API_URL: cfg.apiUrl, TEST_ORIGIN: cfg.clientOrigin },
    )
  } finally {
    await stopAll()
  }
  process.exitCode = code
}

main().catch(async (err) => {
  console.error('integration run failed:', err instanceof Error ? err.message : err)
  await stopAll()
  process.exitCode = 1
})
