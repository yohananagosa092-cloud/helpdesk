import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Button, ErrorBox, Loading, MockBadge, StatusBadge } from '../components/ui'
import { api, ApiError } from '../lib/api'
import {
  CATEGORIES,
  CATEGORY_LABEL,
  EVENT_LABEL,
  formatDate,
  OUTBOX_LABEL,
  STATUS_LABEL,
  type TicketCategory,
  type TicketStatus,
} from '../lib/labels'

type Message = {
  id: number
  direction: 'inbound' | 'outbound'
  fromEmail: string
  toEmail: string
  subject: string
  body: string
  createdAt: string
  author: { id: string; name: string } | null
  outbox: { id: number; status: string; attempts: number; sentAt: string | null; providerMessageId: string | null } | null
}
type Event = { id: number; action: string; actorType: 'staff' | 'system'; actor: { name: string } | null; details: Record<string, unknown> | null; createdAt: string }
type TicketRef = { id: number; subject: string; status: TicketStatus }
type Ticket = {
  id: number
  subject: string
  requesterEmail: string
  status: TicketStatus
  category: TicketCategory
  version: number
  createdAt: string
  updatedAt: string
  messages: Message[]
  events: Event[]
  parent: TicketRef | null
  followUps: TicketRef[]
  myDraft: { body: string; version: number } | null
  allowedTransitions: TicketStatus[]
}
type AiResponse<T> = { mode: string; suggestion: T }
type Classify = { category: TicketCategory; reason: string }
type Summary = { problem: string; actionsTaken: string[]; missingInfo: string[]; sourceMessageIds: number[] }
type ReplySuggestion = { kind: 'answer' | 'clarification'; draft: string; sources: { id: string; version: number }[]; missingInfo: string[] }

// תווית כפתור לכל מעבר מצב
const TRANSITION_LABEL: Record<TicketStatus, string> = { open: 'פתיחה מחדש', resolved: 'סימון כטופלה', closed: 'סגירה סופית' }

// מתרגם שגיאה מהשרת להודעה לנציג (עם מזהה תקלה אם יש)
function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.message
  return err instanceof Error ? err.message : 'שגיאה לא צפויה'
}

// מסך פרטי פנייה (מתכונים E04, E05, E08, E11, E12)
export default function TicketDetailPage() {
  const { id } = useParams()
  const location = useLocation()
  const backTo = (location.state as { from?: string } | null)?.from ?? '/tickets'

  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  // טיוטה: הטקסט בעורך, הגרסה השמורה, ומזהה פעולה קבוע לאישור הנוכחי (מונע כפילות בלחיצה כפולה)
  const [draft, setDraft] = useState('')
  const [draftVersion, setDraftVersion] = useState<number | undefined>(undefined)
  const [draftSaved, setDraftSaved] = useState(true)
  const [showPreview, setShowPreview] = useState(false)
  const pendingRequest = useRef<{ id: string; body: string } | null>(null)
  const draftLoaded = useRef(false)

  // תוצאות AI (הצעות בלבד, לא נשמרות)
  const [aiError, setAiError] = useState<string | null>(null)
  const [classify, setClassify] = useState<Classify | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [replySuggestion, setReplySuggestion] = useState<ReplySuggestion | null>(null)
  const [polished, setPolished] = useState<string | null>(null)

  // טוען את הפנייה. הטיוטה נטענת לעורך רק בפעם הראשונה, כדי לא לדרוס טקסט שהנציג מקליד
  const load = useCallback(async () => {
    try {
      const t = await api<Ticket>(`/api/tickets/${id}`)
      setTicket(t)
      setLoadError(null)
      if (!draftLoaded.current) {
        draftLoaded.current = true
        setDraft(t.myDraft?.body ?? '')
        setDraftVersion(t.myDraft?.version)
      }
    } catch (err) {
      setLoadError(err instanceof ApiError && err.status === 404 ? 'הפנייה לא נמצאה' : errorText(err))
    }
  }, [id])

  useEffect(() => {
    draftLoaded.current = false
    load()
  }, [load])

  // כל עוד יש תשובה שממתינה בתור, מרעננים כל שנייה וחצי כדי לראות מתי ה-worker סיים
  const waiting = ticket?.messages.some((m) => m.outbox && (m.outbox.status === 'pending' || m.outbox.status === 'processing'))
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(load, 1500)
    return () => clearInterval(timer)
  }, [waiting, load])

  // מריץ פעולה מול השרת, מציג הודעה ומרענן. שגיאת 409 (גרסה ישנה) מרעננת את הנתונים
  async function act(fn: () => Promise<unknown>, okText: string) {
    setBusy(true)
    setNotice(null)
    try {
      await fn()
      setNotice({ kind: 'ok', text: okText })
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) })
    } finally {
      setBusy(false)
      await load()
    }
  }

  // שינוי מצב עם הגרסה שמוצגת במסך
  function changeStatus(status: TicketStatus) {
    if (!ticket) return
    act(() => api(`/api/tickets/${ticket.id}/status`, { method: 'PATCH', body: JSON.stringify({ status, version: ticket.version }) }), `המצב עודכן ל"${STATUS_LABEL[status]}"`)
  }

  // שינוי קטגוריה (ידני, או אישור של הצעת AI)
  function changeCategory(category: TicketCategory, source: 'manual' | 'ai_suggestion') {
    if (!ticket) return
    act(
      () => api(`/api/tickets/${ticket.id}/category`, { method: 'PATCH', body: JSON.stringify({ category, version: ticket.version, source }) }),
      `הקטגוריה עודכנה ל"${CATEGORY_LABEL[category]}"`,
    ).then(() => setClassify(null))
  }

  // שמירת טיוטה. בכשל הטקסט נשאר בעורך
  async function saveDraft() {
    if (!ticket) return
    setBusy(true)
    setNotice(null)
    try {
      const saved = await api<{ version: number }>(`/api/tickets/${ticket.id}/draft`, {
        method: 'PUT',
        body: JSON.stringify({ body: draft, version: draftVersion }),
      })
      setDraftVersion(saved.version)
      setDraftSaved(true)
      setNotice({ kind: 'ok', text: 'הטיוטה נשמרה' })
    } catch (err) {
      setNotice({ kind: 'error', text: `הטיוטה לא נשמרה: ${errorText(err)}. הטקסט נשאר בעורך.` })
    } finally {
      setBusy(false)
    }
  }

  // אישור ושליחה: אותו טקסט = אותו מזהה פעולה, כך שלחיצה כפולה או ניסיון חוזר לא יוצרים שתי הודעות
  async function approveReply() {
    if (!ticket) return
    if (!pendingRequest.current || pendingRequest.current.body !== draft) {
      pendingRequest.current = { id: crypto.randomUUID(), body: draft }
    }
    const request = pendingRequest.current
    setBusy(true)
    setNotice(null)
    try {
      await api(`/api/tickets/${ticket.id}/replies`, {
        method: 'POST',
        body: JSON.stringify({ clientRequestId: request.id, body: request.body }),
      })
      setNotice({ kind: 'ok', text: 'התשובה אושרה ונכנסה לתור השליחה. היא עדיין לא נשלחה.' })
      setDraft('')
      setDraftVersion(undefined)
      setDraftSaved(true)
      setShowPreview(false)
      pendingRequest.current = null
    } catch (err) {
      setNotice({ kind: 'error', text: `האישור נכשל: ${errorText(err)}. הטיוטה נשמרה בעורך.` })
    } finally {
      setBusy(false)
      await load()
    }
  }

  // קריאה לפעולת AI. כשל מוצג כהודעה, והטיפול הידני ממשיך
  async function runAi<T>(path: string, body?: unknown): Promise<T | null> {
    if (!ticket) return null
    setAiError(null)
    setBusy(true)
    try {
      const res = await api<AiResponse<T>>(`/api/tickets/${ticket.id}/ai/${path}`, { method: 'POST', body: JSON.stringify(body ?? {}) })
      return res.suggestion
    } catch (err) {
      setAiError(errorText(err))
      return null
    } finally {
      setBusy(false)
    }
  }

  if (loadError) return <ErrorBox message={loadError} onRetry={load} />
  if (!ticket) return <Loading />
  const closed = ticket.status === 'closed'

  return (
    <section className="space-y-5">
      <Link to={backTo} className="text-sm text-blue-700 hover:underline">→ חזרה לרשימה</Link>

      {/* כותרת ופרטי הפנייה */}
      <div className="space-y-2 rounded-lg border bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold"><bdi>{ticket.subject}</bdi></h1>
          <span data-testid="ticket-status"><StatusBadge status={ticket.status} /></span>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm md:grid-cols-4">
          <div><dt className="text-slate-500">מספר</dt><dd>#{ticket.id}</dd></div>
          <div><dt className="text-slate-500">פונה</dt><dd><bdi dir="ltr">{ticket.requesterEmail}</bdi></dd></div>
          <div><dt className="text-slate-500">קטגוריה</dt><dd data-testid="ticket-category">{CATEGORY_LABEL[ticket.category]}</dd></div>
          <div><dt className="text-slate-500">גרסה</dt><dd data-testid="ticket-version">{ticket.version}</dd></div>
          <div><dt className="text-slate-500">נפתחה</dt><dd>{formatDate(ticket.createdAt)}</dd></div>
          <div><dt className="text-slate-500">עודכנה</dt><dd>{formatDate(ticket.updatedAt)}</dd></div>
        </dl>
        {ticket.parent && (
          <p className="text-sm">המשך לפנייה <Link className="text-blue-700 hover:underline" to={`/tickets/${ticket.parent.id}`}>#{ticket.parent.id}</Link></p>
        )}
        {ticket.followUps.length > 0 && (
          <p className="text-sm" data-testid="followups">
            פניות המשך:{' '}
            {ticket.followUps.map((f) => (
              <Link key={f.id} className="me-2 text-blue-700 hover:underline" to={`/tickets/${f.id}`}>#{f.id}</Link>
            ))}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {ticket.allowedTransitions.map((s) => (
            <Button key={s} variant={s === 'closed' ? 'danger' : 'secondary'} disabled={busy} onClick={() => changeStatus(s)}>
              {TRANSITION_LABEL[s]}
            </Button>
          ))}
          {closed && <span className="text-sm text-slate-500">הפנייה סגורה. מצב סגור הוא סופי.</span>}
          {!closed && (
            <label className="ms-auto text-sm">
              קטגוריה:{' '}
              <select
                aria-label="שינוי קטגוריה"
                value={ticket.category}
                disabled={busy}
                onChange={(e) => changeCategory(e.target.value as TicketCategory, 'manual')}
                className="rounded border px-2 py-1"
              >
                {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      {notice && (
        <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`rounded p-2 text-sm ${notice.kind === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800'}`}>
          {notice.text}
        </p>
      )}

      {/* התכתבות. תוכן דוא"ל מוצג כטקסט בלבד (React לא מפעיל HTML שבתוכו) */}
      <div className="space-y-3">
        <h2 className="font-semibold">התכתבות</h2>
        {ticket.messages.length === 0 && <p className="text-slate-500">אין הודעות</p>}
        {ticket.messages.map((m) => (
          <article key={m.id} data-testid={`message-${m.id}`} className={`rounded-lg border p-3 ${m.direction === 'inbound' ? 'bg-white' : 'bg-blue-50'}`}>
            <header className="mb-1 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
              <span>
                הודעה #{m.id} · {m.direction === 'inbound' ? 'נכנסת מ-' : `תשובת צוות (${m.author?.name ?? ''}) אל `}
                <bdi dir="ltr">{m.direction === 'inbound' ? m.fromEmail : m.toEmail}</bdi>
              </span>
              <span>{formatDate(m.createdAt)}</span>
            </header>
            <p dir="auto" className="whitespace-pre-wrap break-words">{m.body}</p>
            {m.outbox && (
              <p data-testid={`outbox-${m.id}`} className="mt-2 text-xs font-medium text-slate-600">
                מצב שליחה: {OUTBOX_LABEL[m.outbox.status] ?? m.outbox.status}
              </p>
            )}
          </article>
        ))}
      </div>

      {/* סיוע AI: הצעות בלבד. שום דבר לא משתנה ולא נשלח בלי אישור של הנציג */}
      <div className="space-y-3 rounded-lg border bg-white p-4">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold">סיוע AI</h2>
          <MockBadge what="AI" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={busy || closed} onClick={async () => setClassify(await runAi<Classify>('classify'))}>הצע קטגוריה</Button>
          <Button variant="secondary" disabled={busy} onClick={async () => setSummary(await runAi<Summary>('summary'))}>סכם התכתבות</Button>
          <Button variant="secondary" disabled={busy || closed} onClick={async () => setReplySuggestion(await runAi<ReplySuggestion>('reply'))}>הצע טיוטת תשובה</Button>
        </div>
        {aiError && <p role="alert" className="text-sm text-red-700">{aiError}</p>}
        {classify && (
          <div data-testid="ai-classify" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">
            <p>הצעה: <strong>{CATEGORY_LABEL[classify.category]}</strong></p>
            <p className="text-slate-600">נימוק: {classify.reason}</p>
            <div className="mt-2 flex gap-2">
              <Button disabled={busy || classify.category === ticket.category} onClick={() => changeCategory(classify.category, 'ai_suggestion')}>אישור הקטגוריה</Button>
              <Button variant="secondary" onClick={() => setClassify(null)}>דחייה</Button>
            </div>
          </div>
        )}
        {summary && (
          <div data-testid="ai-summary" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">
            <p><strong>הבעיה:</strong> <span dir="auto">{summary.problem}</span></p>
            <p><strong>מה נעשה:</strong> {summary.actionsTaken.join('; ') || 'אין'}</p>
            <p><strong>מידע חסר:</strong> {summary.missingInfo.join('; ') || 'אין'}</p>
            <p className="text-slate-600">מבוסס על הודעות: {summary.sourceMessageIds.map((i) => `#${i}`).join(', ')}</p>
          </div>
        )}
        {replySuggestion && (
          <div data-testid="ai-reply" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">
            <p className="mb-1">{replySuggestion.kind === 'answer' ? 'טיוטה מוצעת' : 'אין מספיק ידע: מוצעת בקשת הבהרה'}</p>
            <p dir="auto" className="whitespace-pre-wrap rounded bg-white p-2">{replySuggestion.draft}</p>
            <p className="mt-1 text-slate-600" data-testid="ai-sources">
              מקורות: {replySuggestion.sources.length ? replySuggestion.sources.map((s) => `${s.id} (גרסה ${s.version})`).join(', ') : 'אין'}
            </p>
            <div className="mt-2 flex gap-2">
              <Button disabled={busy} onClick={() => { setDraft(replySuggestion.draft); setDraftSaved(false); setReplySuggestion(null) }}>העתקה לעורך הטיוטה</Button>
              <Button variant="secondary" onClick={() => setReplySuggestion(null)}>דחייה</Button>
            </div>
          </div>
        )}
      </div>

      {/* טיוטה, תצוגה מקדימה ואישור */}
      {!closed && (
        <div className="space-y-3 rounded-lg border bg-white p-4">
          <h2 className="font-semibold">תשובה לפונה</h2>
          <textarea
            aria-label="טיוטת תשובה"
            dir="auto"
            rows={6}
            value={draft}
            onChange={(e) => { setDraft(e.target.value); setDraftSaved(false); setShowPreview(false) }}
            className="w-full rounded border p-2"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" disabled={busy || !draft.trim()} onClick={saveDraft}>שמירת טיוטה</Button>
            <Button variant="secondary" disabled={busy || !draft.trim()} onClick={async () => setPolished((await runAi<{ text: string }>('polish', { text: draft }))?.text ?? null)}>
              ליטוש ניסוח (AI)
            </Button>
            <Button disabled={busy || !draft.trim()} onClick={() => setShowPreview(true)}>תצוגה מקדימה ואישור</Button>
            <span className="text-xs text-slate-500">{draftSaved ? 'הטיוטה שמורה' : 'יש שינויים שלא נשמרו'}</span>
          </div>
          {polished && (
            <div data-testid="ai-polish" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">
              <p className="mb-1">ניסוח מוצע (העובדות לא אמורות להשתנות, בדקו לפני שמחליפים):</p>
              <p dir="auto" className="whitespace-pre-wrap rounded bg-white p-2">{polished}</p>
              <div className="mt-2 flex gap-2">
                <Button onClick={() => { setDraft(polished); setDraftSaved(false); setPolished(null) }}>החלפה בטיוטה</Button>
                <Button variant="secondary" onClick={() => setPolished(null)}>דחייה</Button>
              </div>
            </div>
          )}
          {showPreview && (
            <div data-testid="reply-preview" className="space-y-1 rounded border p-3 text-sm">
              <p><strong>אל:</strong> <bdi dir="ltr">{ticket.requesterEmail}</bdi></p>
              <p><strong>נושא:</strong> <bdi>{ticket.subject.startsWith('Re:') ? ticket.subject : `Re: ${ticket.subject}`}</bdi></p>
              <p dir="auto" className="whitespace-pre-wrap rounded bg-slate-50 p-2">{draft}</p>
              <div className="flex gap-2 pt-1">
                <Button disabled={busy} onClick={approveReply}>אישור ושליחה לתור</Button>
                <Button variant="secondary" onClick={() => setShowPreview(false)}>ביטול</Button>
              </div>
              <p className="text-xs text-slate-500">הדוא"ל במצב הדגמה (mock): הוא לא יוצא לרשת.</p>
            </div>
          )}
        </div>
      )}

      {/* יומן פעולות */}
      <div className="space-y-2">
        <h2 className="font-semibold">היסטוריית פעולות</h2>
        <ol className="divide-y rounded-lg border bg-white text-sm" data-testid="audit-log">
          {ticket.events.map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-2 p-2">
              <span>
                {EVENT_LABEL[e.action] ?? e.action}
                {e.action === 'ticket.status_changed' && e.details && ` (${STATUS_LABEL[e.details.from as TicketStatus]} ← ${STATUS_LABEL[e.details.to as TicketStatus]})`}
                {e.action === 'ticket.category_changed' && e.details && ` (${CATEGORY_LABEL[e.details.to as TicketCategory]}${e.details.source === 'ai_suggestion' ? ', הצעת AI שאושרה' : ''})`}
              </span>
              <span className="text-slate-500">{e.actorType === 'system' ? 'מערכת' : e.actor?.name ?? 'משתמש שנמחק'} · {formatDate(e.createdAt)}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
