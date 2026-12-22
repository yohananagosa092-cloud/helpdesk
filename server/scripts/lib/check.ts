// כלי עזר קטנים לסקריפטי הבדיקה של השרת: קריאות HTTP ורישום תוצאות
// לא מדפיסים כאן לעולם עוגיות, סיסמאות או גוף תשובה שמכיל token
import { config } from 'dotenv'

// טוען את .env שבתיקייה הראשית (הסקריפטים רצים מתוך server)
config({ path: '../.env', quiet: true })

// כתובת השרת שנבדק ומקור הלקוח המורשה
export const API_URL = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3001}`
export const ORIGIN = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173'

let passed = 0
let failed = 0

// רושם בדיקה אחת: מדפיס PASS או FAIL עם שם הבדיקה ופרט קצר (למשל קוד HTTP)
export function check(name: string, ok: boolean, detail: string | number = '') {
  if (ok) passed++
  else failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`)
}

// מסכם בסוף ומחזיר קוד יציאה 1 אם משהו נכשל, כדי ש-npm ידווח על כשל
export function finish() {
  console.log(`\n${passed} passed, ${failed} failed`)
  if (failed > 0) process.exitCode = 1
}

export type CallResult = { status: number; cookie: string; body: unknown }
type CallOptions = { method?: string; cookie?: string; origin?: string | null; body?: unknown }

// שולח בקשה לשרת. ברירת המחדל: Origin מורשה. מחזיר סטטוס, עוגיות שהתקבלו (לשימוש בזיכרון בלבד) וגוף
export async function call(path: string, opts: CallOptions = {}): Promise<CallResult> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (opts.cookie) headers.cookie = opts.cookie
  const origin = opts.origin === undefined ? ORIGIN : opts.origin
  if (origin) headers.origin = origin
  const res = await fetch(API_URL + path, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    redirect: 'manual',
  })
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
  const body = await res.json().catch(() => null)
  return { status: res.status, cookie, body }
}

// בודק שהשרת בכלל עונה, כדי שכשל חיבור לא ייראה כמו כשל הרשאה
export async function requireServer() {
  try {
    const res = await fetch(`${API_URL}/api/health`)
    if (!res.ok) throw new Error(`health returned ${res.status}`)
  } catch (err) {
    console.error(`Server at ${API_URL} is not reachable. Start it with: npm run dev`)
    throw err
  }
}
