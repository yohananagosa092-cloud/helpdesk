// תרגומים לעברית ופונקציות תצוגה משותפות לכל המסכים

export const STATUSES = ['open', 'resolved', 'closed'] as const
export const CATEGORIES = ['general_question', 'technical_question', 'refund_request'] as const
export type TicketStatus = (typeof STATUSES)[number]
export type TicketCategory = (typeof CATEGORIES)[number]

export const STATUS_LABEL: Record<TicketStatus, string> = { open: 'פתוחה', resolved: 'טופלה', closed: 'סגורה' }
export const CATEGORY_LABEL: Record<TicketCategory, string> = {
  general_question: 'שאלה כללית',
  technical_question: 'שאלה טכנית',
  refund_request: 'בקשת החזר',
}

// צבע תגית לכל מצב
export const STATUS_CLASS: Record<TicketStatus, string> = {
  open: 'bg-blue-100 text-blue-800',
  resolved: 'bg-green-100 text-green-800',
  closed: 'bg-slate-200 text-slate-700',
}

// מצבי פריט בתור השליחה, כפי שהנציג רואה אותם. "ממתין" אינו "נשלח"
export const OUTBOX_LABEL: Record<string, string> = {
  pending: 'ממתין בתור לשליחה',
  processing: 'בשליחה',
  sent: 'נשלח (mock)',
  failed: 'השליחה נכשלה',
  unknown: 'תוצאת השליחה לא ידועה',
}

// שמות הפעולות ביומן הפעולות
export const EVENT_LABEL: Record<string, string> = {
  'ticket.created_from_email': 'פנייה נפתחה מדוא"ל',
  'ticket.created_as_followup': 'פנייה נפתחה כהמשך לפנייה סגורה',
  'message.received': 'התקבלה הודעה נוספת',
  'ticket.status_changed': 'מצב שונה',
  'ticket.category_changed': 'קטגוריה שונתה',
  'reply.queued': 'תשובה אושרה ונכנסה לתור',
  'reply.sent': 'תשובה נשלחה (mock)',
  'reply.failed': 'שליחת תשובה נכשלה',
  'reply.outcome_unknown': 'תוצאת שליחה לא ידועה',
  'reply.requeued': 'תשובה הוחזרה לתור על ידי מנהל',
  'demo.initial_state': 'מצב התחלתי של נתוני תרגול',
}

// תאריך ושעה בעברית
export function formatDate(value: string | Date): string {
  return new Date(value).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })
}
