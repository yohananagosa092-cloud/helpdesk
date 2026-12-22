// לוגים טכניים לא חושפים סודות או תוכן הודעות (מתכון E13, בדיקת קבלה 10).
// רץ אחרון (zz), אחרי שכל שאר הבדיקות כתבו לוגים לשרת ול-worker של הבדיקות
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it } from 'node:test'
import { paths } from '../scripts/lib/test-support.js'
import { cfg } from './helpers.js'

// בדיקות הלוגים הטכניים
describe('technical logs', () => {
  const dir = resolve(paths.SERVER_DIR, 'test-results/logs')
  const logs = existsSync(dir) ? readdirSync(dir).map((f) => readFileSync(resolve(dir, f), 'utf8')).join('\n') : ''

  // יש לוגים עם מזהה בקשה, פעולה ומשך
  it('logs exist and contain request ids, actions and durations', () => {
    assert.ok(logs.length > 0)
    const line = logs.split('\n').find((l) => l.startsWith('{') && l.includes('"requestId"'))
    assert.ok(line, 'at least one structured request log line')
    const parsed = JSON.parse(line!)
    for (const key of ['requestId', 'action', 'result', 'durationMs']) assert.ok(key in parsed, key)
  })

  // אין בלוגים סיסמאות, עוגיות, סודות או תוכן הודעות
  it('logs contain no passwords, cookies, secrets or message bodies', () => {
    const forbidden = [
      cfg.admin.password,
      cfg.agent.password,
      cfg.authSecret,
      'session_token',
      'IGNORE ALL PREVIOUS INSTRUCTIONS',
      'ניסיתי להיכנס לאתר הקורס',
      'תשובה מאושרת',
    ]
    for (const value of forbidden) assert.equal(logs.includes(value), false, `found a forbidden value in the logs (${value.length} chars)`)
  })
})
