// יוצר את משתני סביבת הבדיקות בקובץ .env שבתיקייה הראשית (מתכון T01).
// שומר ערכים קיימים, מוסיף רק מה שחסר, ולא מדפיס סיסמאות או כתובות חיבור.
// הרצה: cd server && npm run setup:test-env
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const ENV_PATH = '../.env'

// מחרוזת אקראית חזקה לסיסמאות ולסוד
function secret(bytes = 24): string {
  return randomBytes(bytes).toString('base64url')
}

// קורא את שמות המשתנים שכבר קיימים, בלי לקרוא את הערכים למסך
function existingKeys(): Set<string> {
  if (!existsSync(ENV_PATH)) throw new Error('Root .env is missing. Copy .env.example to .env first.')
  const keys = readFileSync(ENV_PATH, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z0-9_]+)=/)?.[1])
    .filter((k): k is string => !!k)
  return new Set(keys)
}

// מחשב את הערכים החסרים ומוסיף אותם בסוף הקובץ
function main() {
  const have = existingKeys()
  const port = '55433'
  const dbPassword = secret()
  const wanted: Record<string, string> = {
    TEST_POSTGRES_PASSWORD: dbPassword,
    TEST_POSTGRES_PORT: port,
    TEST_DATABASE_URL: `postgresql://helpdesk_test:${dbPassword}@localhost:${port}/helpdesk_test?schema=public`,
    TEST_API_PORT: '3101',
    TEST_CLIENT_PORT: '5174',
    TEST_BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
    TEST_ADMIN_EMAIL: 'test.admin@example.test',
    TEST_ADMIN_PASSWORD: secret(12),
    TEST_AGENT_EMAIL: 'test.agent@example.test',
    TEST_AGENT_PASSWORD: secret(12),
  }
  // סיסמת המסד וכתובת החיבור חייבות להיווצר יחד, אחרת הן לא יתאימו זו לזו
  if (have.has('TEST_POSTGRES_PASSWORD') !== have.has('TEST_DATABASE_URL')) {
    throw new Error('TEST_POSTGRES_PASSWORD and TEST_DATABASE_URL must both exist or both be missing. Fix .env by hand.')
  }
  const missing = Object.keys(wanted).filter((k) => !have.has(k))
  if (missing.length === 0) {
    console.log('Test environment already configured. Nothing changed.')
    return
  }
  appendFileSync(ENV_PATH, `\n# Test environment (created by setup:test-env)\n${missing.map((k) => `${k}=${wanted[k]}`).join('\n')}\n`)
  console.log(`Added to .env: ${missing.join(', ')}`)
}

main()
