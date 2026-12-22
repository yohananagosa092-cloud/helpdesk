# ראיות Data Grid

הצילומים נאספים ידנית. כל פעולה עסקית מתבצעת דרך האפליקציה (המסכים) או דרך סקריפט ההדגמה, ורק אחר כך מרעננים את Data Grid. לא עורכים טבלאות ישירות בכלי.

## חיבור

| הגדרה | מסד פיתוח | מסד בדיקות (לפי הצורך) |
|---|---|---|
| שם החיבור בכלי | `DEV helpdesk :5433` | `TEST helpdesk_test :55433` |
| Host | `localhost` | `localhost` |
| Port | `5433` | `55433` |
| Database | `helpdesk` | `helpdesk_test` |
| User | `helpdesk` | `helpdesk_test` |
| Password | `POSTGRES_PASSWORD` מתוך `.env` | `TEST_POSTGRES_PASSWORD` מתוך `.env` |

שם החיבור מופיע בכל צילום, כדי שיהיה ברור באיזו סביבה מדובר. את הסיסמה מקלידים בכלי ולא מצלמים אותה.

**לפני כל צילום מסתירים:** עמודות `password` (בטבלה `Account`), `token` (בטבלה `Session`), `accessToken`, `refreshToken`, `idToken`, ועוגיות ומפתחות אם מופיעים. אפשר להסתיר עמודה בכלי, או לבחור רק עמודות מותרות בשאילתה. אין צורך בערך סודי כדי להראות קשר בין רשומות: מספיקים `id` ו-`userId`.

## הכנה

1. `docker compose up -d`.
2. בטרמינל אחד: `cd server`, ואז `npm run dev`.
3. בטרמינל שני: `cd client`, ואז `npm run dev`.
4. פותחים את `http://localhost:5173`.

## ראיה 1: User, Account, Session, Verification

1. **לפני:** ב-Data Grid פותחים את `User`, `Account`, `Session`, `Verification`. מצלמים את `Verification` גם כשהיא ריקה, כדי להראות את הסכמה שלה.
2. **פעולה:** נכנסים לאפליקציה כמנהלת.
3. **אחרי כניסה:** מרעננים את `Session` ומצלמים שורה חדשה עם `userId` של המנהלת ו-`expiresAt` עתידי. מצלמים את `Account` ומראים ש-`userId` שווה ל-`User.id` ו-`providerId = credential`.
4. **פעולה:** לוחצים "יציאה".
5. **אחרי יציאה:** מרעננים את `Session`: השורה נמחקה.

שאילתה לצילום, בלי עמודות סודיות:

```sql
select u.id, u.email, u.role, a."providerId", a."userId" as account_user, s.id as session_id, s."expiresAt"
from "User" u
join "Account" a on a."userId" = u.id
left join "Session" s on s."userId" = u.id
order by u.email;
```

## ראיה 2: Ticket, Message, AuditEvent

1. **פעולה:** בתיקייה `server` מריצים `npm run demo:inbox`. הפלט מראה את מספר הפנייה.
2. **צילום:** ב-`Ticket`, `Message` ו-`AuditEvent` מסננים לפי מספר הפנייה. רואים פנייה `open` עם `version` מסוים, הודעה עם `ticketId` של הפנייה, ואירוע `ticket.created_from_email` עם `actorType = system`.
3. **פעולה:** באפליקציה פותחים את הפנייה ולוחצים "סימון כטופלה".
4. **אחרי:** מרעננים. `status = resolved`, `version` עלה ב-1, ונוסף אירוע `ticket.status_changed` עם `actorUserId` של המשתמשת המחוברת.

```sql
select t.id, t.status, t.category, t.version, t."updatedAt",
       (select count(*) from "Message" m where m."ticketId" = t.id) as messages,
       (select string_agg(e.action || ':' || e."actorType", ', ' order by e.id) from "AuditEvent" e where e."ticketId" = t.id) as events
from "Ticket" t where t.id = <מספר הפנייה>;
```

## ראיה 3: ייחודיות וקשר לפנייה קודמת

1. **לפני:** סופרים הודעות עם `externalMessageId = 'course-login-001'` (צפוי: 1).
2. **פעולה:** מריצים שוב `npm run demo:inbox`. הפלט צריך להראות `duplicate`.
3. **אחרי:** מרעננים. הספירה נשארת 1.
4. **פעולה:** באפליקציה מעבירים את אותה פנייה ל"טופלה" ואז ל"סגירה סופית". אחר כך מריצים `npm run demo:inbox -- course-login-reply.json`. הפלט צריך להראות `followup` ומספר פנייה חדש.
5. **אחרי:** ב-`Ticket` רואים פנייה חדשה במצב `open` עם `parentTicketId` ששווה למספר הפנייה הסגורה.

```sql
select provider, "externalMessageId", count(*) from "Message"
where "externalMessageId" in ('course-login-001', 'course-login-reply-001')
group by provider, "externalMessageId";

select id, status, "parentTicketId", "requesterEmail" from "Ticket" order by id desc limit 5;
```

## ראיה 4: Draft, Outbox והודעה יוצאת

1. **פעולה:** באפליקציה פותחים פנייה פתוחה, כותבים טיוטה ולוחצים "שמירת טיוטה".
2. **צילום:** ב-`Draft` יש שורה לפנייה. ב-`Outbox` אין שורה חדשה.
3. **פעולה:** לוחצים "תצוגה מקדימה ואישור" ואז "אישור ושליחה לתור".
4. **צילום:** ב-`Outbox` יש פריט אחד `pending` עם `messageId`. ב-`Message` יש הודעה `outbound` עם `externalMessageId` ריק. השורה ב-`Draft` נמחקה.
5. **פעולה:** בטרמינל שלישי: `cd server`, ואז `npm run dev:outbox` (ה-worker). מחכים לשורה `WORKER_READY`, ואז כמה שניות.
6. **אחרי:** מרעננים. `Outbox.status = sent` עם `providerMessageId` ו-`sentAt`. בהודעה היוצאת `externalMessageId` שווה ל-`providerMessageId`. ב-`MockMailbox` יש שורה אחת לאותו `outboxId`.

```sql
select o.id, o.status, o.attempts, o."providerMessageId", o."sentAt", m.id as message_id, m.direction, m."externalMessageId",
       (select count(*) from "MockMailbox" mb where mb."outboxId" = o.id) as mock_results
from "Outbox" o join "Message" m on m.id = o."messageId"
order by o.id desc limit 5;
```

## טבלת הראיות (למלא אחרי הצילום)

| # | סביבה | פעולה | מזהה רשומה | צפוי | בפועל | צילום |
|---|---|---|---|---|---|---|
| 1 | DEV :5433 | כניסה ויציאה של מנהלת | User id: ___ / Session id: ___ | session נוצר בכניסה ונמחק ביציאה | ___ | `docs/datagrid-1-*.png` |
| 2 | DEV :5433 | `demo:inbox` ואז "סימון כטופלה" | Ticket id: ___ | open → resolved, version +1, אירוע חדש | ___ | `docs/datagrid-2-*.png` |
| 3 | DEV :5433 | קליטה חוזרת, סגירה, קליטת תשובה | Ticket id: ___ → ___ | הודעה אחת; פנייה חדשה עם parentTicketId | ___ | `docs/datagrid-3-*.png` |
| 4 | DEV :5433 | טיוטה, אישור, worker | Outbox id: ___ | בלי Outbox לפני אישור; פריט אחד; sent ומזהה ספק | ___ | `docs/datagrid-4-*.png` |
