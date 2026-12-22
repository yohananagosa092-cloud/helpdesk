// כלי עזר לבדיקות האינטגרציה. כולם עובדים מול שרת ומסד הבדיקות בלבד (test-support בודק את היעד)
import { readFixture } from '../src/lib/fixtures.js'
import { fixtureInboundAdapter, receiveInboundMessage } from '../src/services/inbound.js'
import { testConfig, testPrisma } from '../scripts/lib/test-support.js'

export const cfg = testConfig()
export const prisma = testPrisma(cfg)
export const API = process.env.API_URL ?? cfg.apiUrl
export const ORIGIN = process.env.TEST_ORIGIN ?? cfg.clientOrigin

export type Res = { status: number; body: any; cookie: string }
type Opts = { method?: string; cookie?: string; origin?: string | null; body?: unknown }

// שולח בקשה לשרת הבדיקות. ברירת מחדל: Origin מורשה של לקוח הבדיקות
export async function call(path: string, opts: Opts = {}): Promise<Res> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (opts.cookie) headers.cookie = opts.cookie
  const origin = opts.origin === undefined ? ORIGIN : opts.origin
  if (origin) headers.origin = origin
  const res = await fetch(API + path, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    redirect: 'manual',
  })
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  return { status: res.status, body: await res.json().catch(() => null), cookie }
}

// כניסה ומחזיר את העוגייה (בזיכרון בלבד)
export async function login(email: string, password: string): Promise<string> {
  const r = await call('/api/auth/sign-in/email', { method: 'POST', body: { email, password } })
  if (r.status !== 200 || !r.cookie) throw new Error(`login failed for test account (${r.status})`)
  return r.cookie
}

export const loginAdmin = () => login(cfg.admin.email, cfg.admin.password)
export const loginAgent = () => login(cfg.agent.email, cfg.agent.password)

// קולט קובץ fixture דרך שירות הקליטה האמיתי, עם אפשרות לשנות שדות לבדיקה מסוימת
export function inbound(file: string, overrides: Record<string, unknown> = {}) {
  const raw = { ...(readFixture(`inbound/${file}`) as object), ...overrides }
  return receiveInboundMessage(prisma, fixtureInboundAdapter.toEvent(raw))
}

// מחכה שתנאי יתקיים (למשל שה-worker יסיים), עד timeout
export async function waitFor<T>(fn: () => Promise<T | null | undefined | false>, timeoutMs = 15_000): Promise<T> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const v = await fn()
    if (v) return v
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`condition not met within ${timeoutMs}ms`)
}
