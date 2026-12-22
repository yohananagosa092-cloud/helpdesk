# חוזה ה-API

כל הנתיבים מתחת ל-`/api`. הגוף והתשובות ב-JSON. שרת הפיתוח: `http://localhost:3001` (הלקוח פונה דרך ה-proxy של Vite).

## כללים לכל הנתיבים

- **התחברות:** עוגיית session של Better Auth (HttpOnly). אין token ב-`localStorage`.
- **Origin:** כל בקשת כתיבה (`POST`, `PUT`, `PATCH`, `DELETE`), כולל `/api/auth/*`, חייבת להגיע עם `Origin` השווה ל-`CLIENT_ORIGIN`. אחרת מוחזר `403 FORBIDDEN_ORIGIN`.
- **תפקיד:** נקרא תמיד מהמסד בכל בקשה. שדה `role` שהלקוח שולח לא משפיע.
- **מבנה שגיאה:** `{ "error": "CODE", "message": "הסבר בעברית", "details"?: ..., "requestId"?: "..." }`. כל תשובה כוללת את הכותרת `X-Request-Id`.
- **גודל גוף:** עד 100kb. מעבר לזה מוחזר `413`. JSON שבור מחזיר `400`.

| קוד | מתי |
|---|---|
| 400 `INVALID_INPUT` | קלט לא עובר ולידציה (Zod). שדות לא מוכרים בנתיבי המשתמשים נדחים |
| 401 `UNAUTHORIZED` | אין session תקף (חסר, פג, בוטל או שהחשבון נמחק) |
| 403 `FORBIDDEN` / `FORBIDDEN_ORIGIN` | נציג בנתיב מנהל / Origin זר או חסר |
| 404 `TICKET_NOT_FOUND` וכו׳ | הרשומה או הנתיב לא קיימים |
| 409 | התנגשות: גרסה ישנה, מעבר מצב אסור, אימייל כפול, מחיקה אסורה, מזהה פעולה בשימוש חוזר |
| 502 `AI_INVALID_OUTPUT` / 503 `AI_TIMEOUT` | כשל של שירות ה-AI. הטיפול הידני לא נחסם |

## הזדהות (Better Auth)

| שיטה ונתיב | מי | תיאור |
|---|---|---|
| `POST /api/auth/sign-in/email` | כולם | `{ email, password }`. מחזיר עוגייה. סיסמה שגויה: 401 |
| `POST /api/auth/sign-out` | מחובר | מוחק את שורת ה-Session במסד |
| `POST /api/auth/sign-up/email` | אף אחד | חסום (`disableSignUp`): 400 ולא נוצר חשבון |
| `GET /api/me` | מחובר | `{ user: { id, name, email, role } }` |

## פניות (admin ו-agent)

| שיטה ונתיב | גוף / פרמטרים | תשובה |
|---|---|---|
| `GET /api/dashboard` | | `{ total, byStatus{open,resolved,closed}, byCategory{...}, recentOpen[], generatedAt }` |
| `GET /api/tickets` | `status?`, `category?`, `q?` (נושא או כתובת הפונה, עד 200 תווים), `page` (ברירת מחדל 1), `pageSize` (1 עד 50, ברירת מחדל 20) | `{ items[{id,subject,requesterEmail,category,status,updatedAt}], total, page, pageSize }`. מיון: עדכון אחרון ואז מזהה |
| `GET /api/tickets/:id` | | הפנייה עם `messages` (לפי זמן, כולל מצב ה-outbox), `events`, `parent`, `followUps`, `myDraft`, `allowedTransitions` |
| `PATCH /api/tickets/:id/status` | `{ status, version }` | `{ id, status, category, version, updatedAt }`. מעבר אסור: 409 `INVALID_TRANSITION`. גרסה ישנה: 409 `VERSION_CONFLICT` |
| `PATCH /api/tickets/:id/category` | `{ category, version, source?: "manual" \| "ai_suggestion" }` | כמו למעלה. פנייה סגורה: 409 |
| `PUT /api/tickets/:id/draft` | `{ body, version? }` | `{ id, body, version, updatedAt }`. טיוטה אחת לנציג בכל פנייה. גרסה ישנה: 409 |
| `POST /api/tickets/:id/replies` | `{ clientRequestId (uuid), body }`. אין שדה נמען | 202 `{ messageId, outboxId, duplicate:false }`. אותו מזהה ואותו תוכן: 200 עם אותו פריט. אותו מזהה ותוכן אחר: 409 `IDEMPOTENCY_KEY_REUSED` |

מעברי מצב מותרים: `open → resolved`, `resolved → open`, `resolved → closed`. `closed` סופי. אין נתיב מחיקה לפניות.

## סיוע AI (admin ו-agent, מצב mock)

כל התשובות במבנה `{ mode: "mock", suggestion }`. שום פעולה לא משנה את הפנייה ולא שולחת דוא"ל.

| נתיב | גוף | `suggestion` |
|---|---|---|
| `POST /api/tickets/:id/ai/classify` | | `{ category, reason }` |
| `POST /api/tickets/:id/ai/summary` | | `{ problem, actionsTaken[], missingInfo[], sourceMessageIds[] }`. המזהים שייכים לפנייה |
| `POST /api/tickets/:id/ai/reply` | | `{ kind: "answer" \| "clarification", draft, sources[{id,version}] }`. רק מקורות שנמסרו לשירות. בלי ידע מתאים: `clarification` ו-`sources: []` |
| `POST /api/tickets/:id/ai/polish` | `{ text }` (עד 20,000 תווים; לשירות ה-AI נשלחים עד 8000) | `{ text }` |

## ניהול משתמשים (admin בלבד)

| שיטה ונתיב | גוף | תשובה |
|---|---|---|
| `GET /api/users` | `page?`, `pageSize?` | `{ users[{id,name,email,role,createdAt}], total, page, pageSize }` |
| `POST /api/users` | `{ name, email, password }`. strict: `role` או שדה אחר נדחה ב-400 | 201 `{ user }`. התפקיד תמיד `agent`. אימייל קיים: 409 `EMAIL_TAKEN` |
| `PATCH /api/users/:id` | `{ name?, email? }` (strict) | `{ user }`. אימייל קיים: 409 |
| `DELETE /api/users/:id` | | 200 `{ deleted: true }`. מחיקה עצמית: 409 `CANNOT_DELETE_SELF`. מנהל אחרון: 409 `LAST_ADMIN`. יש היסטוריה (הודעות, אירועים): 409 `USER_HAS_HISTORY`. ה-sessions של החשבון נמחקים |

## תור שליחה (admin בלבד)

| שיטה ונתיב | תשובה |
|---|---|
| `GET /api/admin/outbox` | `{ items[] }`: פריטים במצב `failed` או `unknown`, בלי תוכן ההודעה |
| `POST /api/admin/outbox/:id/requeue` | מחזיר פריט `failed`/`unknown` ל-`pending` אחרי בדיקה ידנית. פריט במצב אחר: 409 |

## מערכת

| נתיב | מי | תיאור |
|---|---|---|
| `GET /api/health` | כולם | `{ status: "ok", uptimeSeconds }` |
| `GET /api/hello` | כולם | הודעת בדיקה ממטלה 1 |
| `GET /api/db-status` | מחובר | חיבור המסד וספירת פניות (במטלה 1 היה פתוח; נסגר במטלה 2) |

## Worker (תהליך נפרד, לא HTTP)

`npm run start:worker`. מדפיס `WORKER_READY mode=mock recovered=N`. תופס פריט `pending` עם `FOR UPDATE SKIP LOCKED` ו-lease של 30 שניות. הצלחה: `sent` ושמירת `providerMessageId` גם בהודעה. כשל ודאי: עד 3 ניסיונות ואז `failed`. תוצאה לא ידועה, או lease שפג אחרי קריסה: `unknown`, בלי שליחה חוזרת אוטומטית.
