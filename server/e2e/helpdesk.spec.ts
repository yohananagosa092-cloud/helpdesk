// בדיקת דפדפן של המערכת המלאה (מתכון E14a, בדיקת קבלה 11).
// הכל רץ מול מסד הבדיקות, שרת 3101 ולקוח 5174. דוא"ל ו-AI במצב mock.
import { expect, test, type Page } from '@playwright/test'
import { resetTestData, startWorker, stopAll, stopService, type Service } from '../scripts/lib/test-support.js'
import { cfg, inbound, prisma } from '../tests/helpers.js'

test.describe.configure({ mode: 'serial' })

let worker: Service | null = null

test.beforeAll(async () => {
  await resetTestData(prisma)
  worker = await startWorker(undefined, 'e2e-worker')
})

test.afterAll(async () => {
  await stopAll()
  await prisma.$disconnect()
})

// נכנס דרך מסך הכניסה ומחכה שהכניסה תסתיים
async function signIn(page: Page, who: { email: string; password: string }) {
  await page.getByLabel('דוא"ל').fill(who.email)
  await page.getByLabel('סיסמה').fill(who.password)
  await page.getByRole('button', { name: 'כניסה' }).click()
  // מחכים שמסך הכניסה ייעלם, כלומר שהעוגייה נקבעה, לפני שעוברים לדף אחר
  await expect(page.getByRole('heading', { name: 'כניסה לצוות התמיכה' })).toBeHidden()
}

// המסלול המלא: דוא"ל, פנייה, AI, תשובה מאושרת שנשלחת (mock), סגירה ופנייה מקושרת
test('full flow: email -> ticket -> AI -> approved reply sent (mock) -> closed -> follow-up', async ({ page }) => {
  // קליטה: אותה הודעה פעמיים יוצרת פנייה אחת
  const first = await inbound('course-login.json')
  const again = await inbound('course-login.json')
  expect(first.outcome).toBe('created')
  expect(again.outcome).toBe('duplicate')
  expect(await prisma.ticket.count()).toBe(1)

  // כניסה כנציג
  await page.goto('/login')
  await signIn(page, cfg.agent)
  await expect(page.getByRole('heading', { name: 'לוח בקרה' })).toBeVisible()

  // כרטיס בלוח הבקרה פותח רשימה מסוננת, והספירה בכרטיס שווה לרשימה
  await expect(page.getByTestId('card-/tickets?status=open')).toHaveText(/^פתוחה\s*1$/)
  await page.getByTestId('card-/tickets?status=open').click()
  await expect(page).toHaveURL(/\/tickets\?status=open$/)
  await expect(page.getByTestId('tickets-total')).toHaveText('נמצאו 1 פניות')

  // מהרשימה לפנייה
  await page.getByRole('link', { name: 'לא מצליח להיכנס לקורס' }).click()
  await expect(page.getByTestId('ticket-status')).toHaveText('פתוחה')

  // הצעת קטגוריה של AI, ואישור שלה על ידי הנציג
  await page.getByRole('button', { name: 'הצע קטגוריה' }).click()
  await expect(page.getByTestId('ai-classify')).toContainText('שאלה טכנית')
  await page.getByRole('button', { name: 'אישור הקטגוריה' }).click()
  await expect(page.getByTestId('ticket-category')).toHaveText('שאלה טכנית')

  // סיכום וטיוטה עם מקור ידע
  await page.getByRole('button', { name: 'סכם התכתבות' }).click()
  await expect(page.getByTestId('ai-summary')).toContainText('מבוסס על הודעות')
  await page.getByRole('button', { name: 'הצע טיוטת תשובה' }).click()
  await expect(page.getByTestId('ai-sources')).toContainText('KB-LOGIN-01')
  await page.getByRole('button', { name: 'העתקה לעורך הטיוטה' }).click()
  const editor = page.getByLabel('טיוטת תשובה')
  await expect(editor).toHaveValue(/כתובת ההרשמה/)
  await editor.fill((await editor.inputValue()) + '\nבדקנו את הרישום שלך במערכת.')
  await page.getByRole('button', { name: 'שמירת טיוטה' }).click()
  await expect(page.getByText('הטיוטה נשמרה')).toBeVisible()

  // בלי אישור אין שום פריט בתור השליחה
  expect(await prisma.outbox.count()).toBe(0)

  // תצוגה מקדימה ואישור בלחיצה כפולה: פריט אחד ותוצאת mock אחת
  await page.getByRole('button', { name: 'תצוגה מקדימה ואישור' }).click()
  await expect(page.getByTestId('reply-preview')).toContainText('student@example.test')
  await page.getByRole('button', { name: 'אישור ושליחה לתור' }).dblclick()
  await expect(page.locator('[data-testid^="outbox-"]')).toHaveText(/נשלח \(mock\)/, { timeout: 20_000 })
  expect(await prisma.outbox.count()).toBe(1)
  expect(await prisma.mockMailbox.count()).toBe(1)

  // טופלה ואז סגורה, ונשאר סגור אחרי רענון
  await page.getByRole('button', { name: 'סימון כטופלה' }).click()
  await expect(page.getByTestId('ticket-status')).toHaveText('טופלה')
  await page.getByRole('button', { name: 'סגירה סופית' }).click()
  await expect(page.getByTestId('ticket-status')).toHaveText('סגורה')
  await page.reload()
  await expect(page.getByTestId('ticket-status')).toHaveText('סגורה')
  await expect(page.getByLabel('טיוטת תשובה')).toHaveCount(0)

  // תשובה חדשה מהפונה לפנייה הסגורה פותחת פנייה מקושרת
  const reply = await inbound('course-login-reply.json')
  expect(reply.outcome).toBe('followup')
  await page.reload()
  await page.getByTestId('followups').getByRole('link').click()
  await expect(page.getByTestId('ticket-status')).toHaveText('פתוחה')
  await expect(page.getByText(`המשך לפנייה #${first.ticketId}`)).toBeVisible()

  // לנציג אין מסך משתמשים
  await expect(page.getByRole('link', { name: 'משתמשים' })).toHaveCount(0)
  await page.goto('/users')
  await expect(page.getByRole('heading', { name: 'אין הרשאה' })).toBeVisible()

  // למנהל יש
  await page.getByRole('button', { name: 'יציאה' }).click()
  await page.goto('/login')
  await signIn(page, cfg.admin)
  await expect(page.getByRole('heading', { name: 'לוח בקרה' })).toBeVisible()
  await page.getByRole('link', { name: 'משתמשים' }).click()
  await expect(page.getByRole('heading', { name: 'משתמשי צוות' })).toBeVisible()
  await expect(page.getByTestId(`user-${cfg.agent.email}`)).toBeVisible()
})

// חיבור שפג: הפעולה הבאה מחזירה למסך הכניסה, ואחרי כניסה חוזרים לאותה פנייה
test('expired session: the next action returns to login, and after login back to the same ticket', async ({ page }) => {
  const t = await inbound('course-question.json')
  await page.goto('/login')
  await signIn(page, cfg.agent)
  await expect(page.getByRole('heading', { name: 'לוח בקרה' })).toBeVisible()
  await page.goto(`/tickets/${t.ticketId}`)
  await expect(page.getByTestId('ticket-status')).toHaveText('פתוחה')

  // ה-session פג במסד (כמו אחרי זמן ארוך בלי פעילות)
  const agent = await prisma.user.findUniqueOrThrow({ where: { email: cfg.agent.email } })
  await prisma.session.updateMany({ where: { userId: agent.id }, data: { expiresAt: new Date(Date.now() - 60_000) } })

  await page.getByRole('button', { name: 'סימון כטופלה' }).click()
  await expect(page.getByRole('heading', { name: 'כניסה לצוות התמיכה' })).toBeVisible()
  expect((await prisma.ticket.findUniqueOrThrow({ where: { id: t.ticketId } })).status).toBe('open')

  await signIn(page, cfg.agent)
  await expect(page).toHaveURL(new RegExp(`/tickets/${t.ticketId}$`))
  await expect(page.getByTestId('ticket-status')).toHaveText('פתוחה')
})

// תקלה ב-AI: מוצגת הודעה והטיפול הידני ממשיך
test('AI failure: an error is shown and manual handling continues', async ({ page }) => {
  const t = await inbound('ai-failure.json')
  await page.goto('/login')
  await signIn(page, cfg.agent)
  await page.goto(`/tickets/${t.ticketId}`)
  await page.getByRole('button', { name: 'הצע קטגוריה' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByTestId('ai-classify')).toHaveCount(0)
  await page.getByRole('button', { name: 'סימון כטופלה' }).click()
  await expect(page.getByTestId('ticket-status')).toHaveText('טופלה')
})

// התאוששות worker: תשובה בתור נשלחת אחרי הפעלה מחדש; שליחה שנקטעה הופכת ל-unknown ולא נשלחת שוב
test('worker recovery: a queued reply is sent after a restart; a send cut mid-way becomes unknown and is not resent', async ({ page }) => {
  await stopService(worker!)
  worker = null
  const t = await inbound('course-question.json', { messageId: 'e2e-recovery-001', subject: 'בדיקת התאוששות' })
  await page.goto('/login')
  await signIn(page, cfg.agent)
  await page.goto(`/tickets/${t.ticketId}`)

  // שתי תשובות מאושרות בזמן שה-worker כבוי
  for (const text of ['תשובה ראשונה בזמן שה-worker כבוי', 'תשובה שנייה שתיתקע באמצע']) {
    await page.getByLabel('טיוטת תשובה').fill(text)
    await page.getByRole('button', { name: 'תצוגה מקדימה ואישור' }).click()
    await page.getByRole('button', { name: 'אישור ושליחה לתור' }).click()
    await expect(page.getByText('התשובה אושרה ונכנסה לתור השליחה')).toBeVisible()
  }
  await expect(page.locator('[data-testid^="outbox-"]')).toHaveText([/ממתין בתור לשליחה/, /ממתין בתור לשליחה/])

  // מדמים קריסה באמצע שליחה של התשובה השנייה: processing עם lease שפג
  const items = await prisma.outbox.findMany({ where: { message: { ticketId: t.ticketId } }, orderBy: { id: 'asc' } })
  await prisma.outbox.update({ where: { id: items[1].id }, data: { status: 'processing', attempts: 1, leaseUntil: new Date(Date.now() - 1000) } })

  worker = await startWorker(undefined, 'e2e-worker-restarted')
  expect(worker.output()).toMatch(/recovered=1/)
  await expect(page.locator('[data-testid^="outbox-"]')).toHaveText([/נשלח \(mock\)/, /תוצאת השליחה לא ידועה/], { timeout: 20_000 })
  expect(await prisma.mockMailbox.count({ where: { outboxId: items[1].id } })).toBe(0)
})
