// מתאם הדואר היוצא (מתכון E08a). במסלול החובה רק mock: שומר את התוצאה במסד ולא שולח לרשת.
// ספק חי יוכל לממש את אותו ממשק בהמשך (הרחבת רשות E09).
import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '../../generated/prisma/client.js'

export type OutboundEmail = { outboxId: number; to: string; from: string; subject: string; body: string; inReplyTo: string | null }

// כשל ודאי לפני שהספק קיבל את ההודעה: בטוח לנסות שוב
export class MailSendFailed extends Error {}
// תוצאה לא ידועה: ייתכן שההודעה נמסרה. אסור לשלוח שוב אוטומטית
export class MailOutcomeUnknown extends Error {}

export interface OutboundEmailAdapter {
  readonly name: string
  // שולח הודעה ומחזיר את מזהה ההודעה אצל הספק. זורק MailSendFailed או MailOutcomeUnknown
  send(email: OutboundEmail): Promise<{ providerMessageId: string }>
}

// ספק ה-mock. idempotent לפי outboxId: אותו פריט לא יוצר שתי תוצאות, גם אם נשלח שוב.
// כדי לבדוק כשלים בלי ספק אמיתי: נמען שמתחיל ב-mail-fail מדמה כשל ודאי,
// ונמען שמתחיל ב-mail-unknown מדמה "נמסר אבל התשובה מהספק אבדה"
export class MockOutboundAdapter implements OutboundEmailAdapter {
  readonly name = 'mock'
  constructor(private prisma: PrismaClient) {}

  async send(email: OutboundEmail) {
    const local = email.to.split('@')[0]
    if (local.startsWith('mail-fail')) throw new MailSendFailed('mock provider rejected the message')

    const existing = await this.prisma.mockMailbox.findUnique({ where: { outboxId: email.outboxId } })
    const delivered =
      existing ??
      (await this.prisma.mockMailbox.create({
        data: {
          outboxId: email.outboxId,
          providerMessageId: `mock-${randomUUID()}@helpdesk.local`,
          toEmail: email.to,
          subject: email.subject,
          body: email.body,
          inReplyTo: email.inReplyTo,
        },
      }))
    if (local.startsWith('mail-unknown')) throw new MailOutcomeUnknown('mock provider did not confirm delivery')
    return { providerMessageId: delivered.providerMessageId }
  }
}

// בוחר מתאם לפי MAIL_MODE. כרגע רק mock; כל ערך אחר נדחה בהפעלה כדי לא לשלוח בטעות
export function createOutboundAdapter(prisma: PrismaClient, mode = process.env.MAIL_MODE ?? 'mock'): OutboundEmailAdapter {
  if (mode === 'mock') return new MockOutboundAdapter(prisma)
  throw new Error(`MAIL_MODE=${mode} is not supported in this project (only mock)`)
}
