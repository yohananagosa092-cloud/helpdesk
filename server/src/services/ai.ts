// שירות AI (מתכונים E10-E12). במסלול החובה AI_MODE=mock: פלטים קבועים שאפשר לבדוק, בלי מפתח ובלי רשת.
// עקרונות:
// - תוכן הודעת לקוח הוא נתון בלבד. אין כאן כלים, אין גישה לתפקידים, ואין שינוי במסד: רק הצעה.
// - כל פלט עובר ולידציה: קטגוריה חוקית, מזהי הודעות ששייכים לפנייה, ומקורות ידע שנמסרו לשירות בלבד.
// - מגבלת קלט ו-timeout. כשל AI מחזיר שגיאה, והטיפול הידני בפנייה ממשיך כרגיל.
import { z } from 'zod'
import { listFixtures, readFixture } from '../lib/fixtures.js'
import { HttpError } from '../lib/http.js'
import { CATEGORIES } from './tickets.js'

export const AI_MODE = process.env.AI_MODE ?? 'mock'
export const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS ?? 3000)
// כמה תווים לכל היותר נשלחים לשירות (שאר ההתכתבות נחתך)
export const AI_MAX_INPUT_CHARS = 8000

export type AiMessage = { id: number; direction: 'inbound' | 'outbound'; body: string; createdAt: Date }
export type AiTicket = { id: number; subject: string; messages: AiMessage[] }
export type KbItem = { id: string; version: number; title: string; keywords: string[]; content: string }

// --- סכמות הפלט: כל תשובה מהספק נבדקת מולן לפני שהיא מגיעה לנציג ---
const classifyOutput = z.object({ category: z.enum(CATEGORIES), reason: z.string().min(1).max(500) })
const summaryOutput = z.object({
  problem: z.string().min(1).max(1000),
  actionsTaken: z.array(z.string().max(300)).max(10),
  missingInfo: z.array(z.string().max(300)).max(10),
  sourceMessageIds: z.array(z.number().int()).min(1),
})
const replyOutput = z.object({
  kind: z.enum(['answer', 'clarification']),
  draft: z.string().min(1).max(5000),
  sources: z.array(z.object({ id: z.string(), version: z.number().int() })),
  missingInfo: z.array(z.string().max(300)).max(10),
})
const polishOutput = z.object({ text: z.string().min(1).max(20_000) })

export type ClassifyResult = z.infer<typeof classifyOutput>
export type SummaryResult = z.infer<typeof summaryOutput>
export type ReplyResult = z.infer<typeof replyOutput>

// הממשק שכל ספק AI מממש. ספק חי (Claude API) יוכל להיכנס כאן בעתיד בלי לשנות את הנתיבים
export interface AIProvider {
  readonly mode: string
  classify(ticket: AiTicket): Promise<unknown>
  summarize(ticket: AiTicket): Promise<unknown>
  suggestReply(ticket: AiTicket, knowledge: KbItem[]): Promise<unknown>
  polishDraft(text: string): Promise<unknown>
}

// מחזיר את כל הטקסט של הפנייה בצורה אחת, לחיפוש מילות מפתח
function ticketText(ticket: AiTicket): string {
  return `${ticket.subject}\n${ticket.messages.map((m) => m.body).join('\n')}`.toLowerCase()
}

// ספק ה-mock: כללים קבועים. סימוני [mock:ai-timeout] ו-[mock:ai-invalid] בנושא מדמים תקלות לבדיקה
export class MockAIProvider implements AIProvider {
  readonly mode = 'mock'

  // מדמה תקלה לפי סימון בנושא הפנייה (רק לבדיקות ולהדגמה)
  private async simulateFailures(ticket: AiTicket) {
    if (ticket.subject.includes('[mock:ai-timeout]')) await new Promise((r) => setTimeout(r, AI_TIMEOUT_MS + 1000))
    if (ticket.subject.includes('[mock:ai-invalid]')) return { broken: true }
    return null
  }

  async classify(ticket: AiTicket) {
    const broken = await this.simulateFailures(ticket)
    if (broken) return broken
    const text = ticketText(ticket)
    if (/להיכנס|כניסה|התחבר|login|סיסמ|גישה/.test(text)) {
      return { category: 'technical_question', reason: 'הפונה מתאר בעיה בכניסה או בגישה לאתר הקורס' }
    }
    if (/החזר|refund|תשלום|כפול/.test(text)) {
      return { category: 'refund_request', reason: 'הפונה מבקש החזר כספי' }
    }
    return { category: 'general_question', reason: 'לא זוהתה בעיה טכנית או בקשת החזר; זו שאלה כללית' }
  }

  async summarize(ticket: AiTicket) {
    const broken = await this.simulateFailures(ticket)
    if (broken) return broken
    const inbound = ticket.messages.filter((m) => m.direction === 'inbound')
    const outbound = ticket.messages.filter((m) => m.direction === 'outbound')
    const first = inbound[0]?.body ?? ticket.subject
    return {
      problem: `${ticket.subject}: ${first.slice(0, 200)}`,
      actionsTaken: outbound.length ? [`נשלחו ${outbound.length} תשובות צוות`] : ['עדיין לא נשלחה תשובה'],
      missingInfo: /מספר|ת"ז|קורס/.test(first) ? [] : ['שם הקורס או מספר הסטודנט'],
      sourceMessageIds: (inbound.length ? inbound : ticket.messages).map((m) => m.id),
    }
  }

  async suggestReply(ticket: AiTicket, knowledge: KbItem[]) {
    const broken = await this.simulateFailures(ticket)
    if (broken) return broken
    // בלי פריט ידע מתאים: מבקשים הבהרה ולא ממציאים עובדות
    if (knowledge.length === 0) {
      return {
        kind: 'clarification',
        draft: 'שלום, תודה על הפנייה. כדי שנוכל לעזור, נשמח לפרטים נוספים: באיזה קורס מדובר ומה בדיוק קרה?',
        sources: [],
        missingInfo: ['פרטים נוספים על הבעיה'],
      }
    }
    const kb = knowledge[0]
    return {
      kind: 'answer',
      draft: `שלום, תודה על הפנייה.\n${kb.content}\nאם הבעיה נמשכת, השיבו להודעה זו ונבדוק יחד.\nצוות התמיכה`,
      sources: [{ id: kb.id, version: kb.version }],
      missingInfo: [],
    }
  }

  // ליטוש שמרני: מסדר רווחים ושורות ומוסיף פתיחה וסיום אם חסרים. לא משנה עובדות או התחייבויות
  async polishDraft(text: string) {
    const lines = text
      .split('\n')
      .map((l) => l.replace(/[ \t]+/g, ' ').trim())
      .filter((l, i, all) => l !== '' || (i > 0 && all[i - 1] !== ''))
    let body = lines.join('\n').trim()
    if (!/^(שלום|היי|hello|hi)/i.test(body)) body = `שלום,\n${body}`
    if (!/צוות התמיכה\s*$/.test(body)) body = `${body}\nצוות התמיכה`
    return { text: body }
  }
}

// טוען את מאגר הידע הלימודי מקובצי fixtures/kb
export function loadKnowledgeBase(): KbItem[] {
  const itemSchema = z.object({
    id: z.string(),
    version: z.number().int(),
    title: z.string(),
    keywords: z.array(z.string()),
    content: z.string(),
  })
  return listFixtures('kb').map((f) => itemSchema.parse(readFixture(f)))
}

// חיפוש פשוט: פריטי ידע שאחת ממילות המפתח שלהם מופיעה בפנייה
export function searchKnowledge(ticket: AiTicket, kb = loadKnowledgeBase()): KbItem[] {
  const text = ticketText(ticket)
  return kb.filter((item) => item.keywords.some((k) => text.includes(k.toLowerCase())))
}

// חותך את הקלט למגבלה: הנושא נשמר, ומההודעות נשמרות האחרונות עד שהמכסה מתמלאת
export function limitInput(ticket: AiTicket): AiTicket {
  let budget = AI_MAX_INPUT_CHARS - ticket.subject.length
  const kept: AiMessage[] = []
  for (const m of [...ticket.messages].reverse()) {
    if (budget <= 0) break
    kept.unshift({ ...m, body: m.body.slice(0, budget) })
    budget -= m.body.length
  }
  return { ...ticket, messages: kept }
}

// מריץ קריאה לספק עם timeout. חריגה מהזמן מחזירה 503 ולא משנה כלום
async function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new HttpError(503, 'AI_TIMEOUT', 'שירות ה-AI לא הגיב בזמן. אפשר להמשיך לטפל בפנייה ידנית')), AI_TIMEOUT_MS)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    clearTimeout(timer)
  }
}

// בודק פלט מול הסכמה. פלט לא תקין לא מגיע לנציג
function validate<T extends z.ZodType>(schema: T, output: unknown): z.infer<T> {
  const parsed = schema.safeParse(output)
  if (!parsed.success) throw new HttpError(502, 'AI_INVALID_OUTPUT', 'שירות ה-AI החזיר תשובה לא תקינה. אפשר להמשיך לטפל בפנייה ידנית')
  return parsed.data
}

// השכבה שהנתיבים קוראים לה: מגבלת קלט, timeout, ולידציה ובדיקת מקורות
export class AiService {
  constructor(private provider: AIProvider = createAiProvider()) {}
  get mode() {
    return this.provider.mode
  }

  async classify(ticket: AiTicket): Promise<ClassifyResult> {
    return validate(classifyOutput, await withTimeout(this.provider.classify(limitInput(ticket))))
  }

  async summarize(ticket: AiTicket): Promise<SummaryResult> {
    const input = limitInput(ticket)
    const result = validate(summaryOutput, await withTimeout(this.provider.summarize(input)))
    // הסיכום חייב להפנות רק להודעות שבאמת שייכות לפנייה
    const known = new Set(ticket.messages.map((m) => m.id))
    if (!result.sourceMessageIds.every((id) => known.has(id))) {
      throw new HttpError(502, 'AI_INVALID_OUTPUT', 'הסיכום הפנה להודעה שלא קיימת בפנייה')
    }
    return result
  }

  async suggestReply(ticket: AiTicket, knowledge: KbItem[]): Promise<ReplyResult> {
    const result = validate(replyOutput, await withTimeout(this.provider.suggestReply(limitInput(ticket), knowledge)))
    // מקור שלא נמסר לשירות נדחה, כדי שהטיוטה לא תצטט ידע שלא קיים
    const given = new Map(knowledge.map((k) => [k.id, k.version]))
    if (!result.sources.every((s) => given.get(s.id) === s.version)) {
      throw new HttpError(502, 'AI_INVALID_OUTPUT', 'הטיוטה ציטטה מקור ידע שלא נמסר לה')
    }
    if (result.kind === 'answer' && result.sources.length === 0) {
      throw new HttpError(502, 'AI_INVALID_OUTPUT', 'טיוטת תשובה בלי מקור ידע נדחתה')
    }
    return result
  }

  async polishDraft(text: string): Promise<{ text: string }> {
    if (text.length > AI_MAX_INPUT_CHARS) throw new HttpError(400, 'AI_INPUT_TOO_LONG', 'הטיוטה ארוכה מדי לליטוש')
    return validate(polishOutput, await withTimeout(this.provider.polishDraft(text)))
  }
}

// בוחר ספק לפי AI_MODE. כרגע רק mock; ערך אחר נדחה כדי לא לשלוח מידע בטעות לשירות חיצוני
export function createAiProvider(mode = AI_MODE): AIProvider {
  if (mode === 'mock') return new MockAIProvider()
  throw new Error(`AI_MODE=${mode} is not supported in this project (only mock)`)
}
