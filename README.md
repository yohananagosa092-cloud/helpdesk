# Helpdesk: מערכת לניהול פניות תמיכה

קורס פיתוח אפליקציות סלולריות, ד״ר פאול אברהמי. **מגישה:** יסכה נגוסה

| גרסה | תגית Git | מה כוללת |
|---|---|---|
| מטלה 1 | `assignment-1` | תשתית: React, Express, PostgreSQL ב-Docker, Prisma, Notifier |
| מטלה 2 | `assignment-2` | המערכת המלאה: הזדהות והרשאות, פניות, משתמשים, קליטת דוא"ל, טיוטות ותור שליחה, סיוע AI, בדיקות |

מזהי ה-commit המלאים של כל תגית נמסרים בטופס ההגשה.

**מצב הדגמה:** דוא"ל ו-AI עובדים במצב **mock**, והמצב מסומן בממשק. לא נשלח דוא"ל לרשת ולא נקרא מודל אמיתי. הנתונים, ההרשאות, הטיוטות ותור השליחה ממומשים במלואם ונשמרים במסד.

## מסמכים

| מסמך | תוכן |
|---|---|
| [project-scope.md](project-scope.md), [tech-stack.md](tech-stack.md), [implementation-plan.md](implementation-plan.md), [CLAUDE.md](CLAUDE.md) | היקף, טכנולוגיות, תוכנית עבודה והנחיות לסוכן |
| [docs/api-contract.md](docs/api-contract.md) | חוזה ה-API |
| [docs/auth-security-audit.md](docs/auth-security-audit.md) | ביקורת הרשאות: ממצאים, תיקונים ובדיקות חוזרות |
| [docs/acceptance-report.md](docs/acceptance-report.md) | דוח 12 בדיקות הקבלה |
| [docs/data-grid.md](docs/data-grid.md) | הוראות וטבלת ראיות ל-Data Grid |
| [docs/handoff.md](docs/handoff.md) | מסירה קצרה: מה עובד, מה פתוח |

## רכיבים

| רכיב | תפקיד |
|---|---|
| `client/` | React + TypeScript + Vite, Tailwind, React Router, React Hook Form + Zod. ממשק בעברית (RTL) |
| `server/src/` | Express 5 + TypeScript. ה-API, Better Auth והשירותים (פניות, קליטה, תשובות, AI, משתמשים) |
| `server/src/worker.ts` | תהליך נפרד ששולח את התשובות מתור ה-Outbox |
| `server/prisma/` | סכמה ומיגרציות |
| `server/fixtures/` | הודעות תרגול (`inbound/`) ומאגר הידע (`kb/`). נתונים סינתטיים בלבד |
| `server/tests/`, `server/e2e/` | בדיקות אינטגרציה (node:test) ובדיקת דפדפן (Playwright) |
| `compose.yaml` | PostgreSQL לפיתוח (`db`) ומסד בדיקות נפרד (`db_test`, פרופיל `test`) |

## גרסאות

| כלי | גרסה שנבדקה |
|---|---|
| Node.js / npm | 24.19.0 / 11.17.0 |
| Docker Desktop | 29.9.3 (ב-Windows נדרש WSL 2) |
| Git | 2.55.0 |
| PostgreSQL | 17 (תמונה `postgres:17-alpine`) |

חבילות עיקריות (הגרסאות המדויקות בקובצי הנעילה): Express 5.3, Prisma 7.10.1 (נעולה), Better Auth 1.7.31, Zod 4.6, React 19.3, React Router 8.5, Vite 8.4, Tailwind 4.3, TypeScript 7.0, Playwright 1.66.1.

המצגת עובדת עם Bun ועם פורט 3000. הפרויקט נשאר על Node.js ו-npm, כפי שהמטלה מתירה: כל `bun run X` במצגת הוא כאן `npm run X`, והשרת על פורט 3001.

## הפעלה מעותק נקי

```bash
git clone <repo-url> helpdesk
cd helpdesk

# 1. משתני סביבה
cp .env.example .env
```

לפני שממשיכים, עורכים את `.env`:
- `POSTGRES_PASSWORD`: סיסמה למסד. אותה סיסמה גם בתוך `DATABASE_URL`.
- `BETTER_AUTH_SECRET`: מחרוזת אקראית של 32 תווים לפחות. ליצירה: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- `SEED_ADMIN_*`, `SEED_AGENT_*`: שם, דוא"ל וסיסמה (8 תווים לפחות) למנהל הראשון ולנציג הבדיקה.

```bash
# 2. מסד הפיתוח
docker compose up -d

# 3. שרת: התקנה (יוצרת גם את לקוח Prisma), מיגרציות, משתמשי התחלה ונתוני תרגול
cd server
npm ci
npx prisma migrate deploy
npm run seed:admin
npm run seed:agent
npm run demo:seed
npm run dev                 # טרמינל 1, משאירים פתוח

# 4. worker לתור השליחה (טרמינל 2)
cd server
npm run dev:outbox          # מדפיס WORKER_READY mode=mock recovered=0

# 5. לקוח (טרמינל 3)
cd client
npm ci
npm run dev
```

נכנסים ב-`http://localhost:5173` עם הדוא"ל והסיסמה שהוגדרו ב-`SEED_ADMIN_*` או ב-`SEED_AGENT_*`.

- **הרצה חוזרת של seed:** בטוחה. משתמש קיים לא משתנה, לא נוצרת כפילות, ופנייה שנציג כבר שינה לא חוזרת למצב ההתחלתי.
- **בלי מצב פיתוח:** `npm run build`, ואז `npm start` ו-`npm run start:worker`.

## כתובות

| מה | כתובת |
|---|---|
| לקוח | http://localhost:5173 |
| שרת API | http://localhost:3001 (הלקוח פונה אליו דרך ה-proxy של Vite: `/api`) |
| PostgreSQL פיתוח | `localhost:5433`, מסד `helpdesk`, משתמש `helpdesk` |
| PostgreSQL בדיקות | `localhost:55433`, מסד `helpdesk_test`, משתמש `helpdesk_test` |

מסכים:
- לכל המחוברים: לוח בקרה `/`, פניות `/tickets`, פרטי פנייה `/tickets/:id`, בדיקת חיבור `/health`.
- למנהלים בלבד: משתמשים `/users`, תקלות שליחה `/admin/outbox`.

## מסד הנתונים ומיגרציות

| מיגרציה | מה עושה |
|---|---|
| `20261205180424_init` | מטלה 1: טבלת `Ticket` |
| `20261222200352_auth_tables` | טבלאות Better Auth: `User` (עם `role`), `Session`, `Account`, `Verification` |
| `20261222210000_tickets_core` | `Message`, `AuditEvent`, `Draft`, `Outbox`, `MockMailbox`. גוף הפנייה ממטלה 1 הועבר להודעה (`provider = legacy`) לפני שהעמודה נמחקה, כך שלא אבדו נתונים. נכתבה ידנית, כי `prisma migrate dev` הציע למחוק עמודות |

אחרי שינוי סכמה: `npm run prisma:migrate -- --name <שם>`. סטטוס: `npm run db:status`. לא מאפסים את מסד הפיתוח.

## קליטת הודעות תרגול (fixtures)

```bash
cd server
npm run demo:inbox                                   # course-login.json
npm run demo:inbox -- course-login-reply.json        # תשובה של אותו פונה
npm run demo:inbox -- course-login-spoof.json        # שולח אחר: לא מצורף לשיחה
```

הפלט מראה מה קרה לכל הודעה: `created`, `appended`, `followup` (תשובה לפנייה סגורה) או `duplicate`. הקבצים נמצאים ב-`server/fixtures/inbound/`.

## Data Grid

חיבור למסד הפיתוח (`localhost:5433`), ולפי הצורך למסד הבדיקות (`localhost:55433`), עם שמות חיבור שמזהים את הסביבה. ההוראות, השאילתות וטבלת הראיות: [docs/data-grid.md](docs/data-grid.md).

## בדיקות

הבדיקות רצות על מסד, שרת ולקוח נפרדים. הן לא נוגעות במסד הפיתוח, וסקריפט ההכנה מסרב לרוץ אם הכתובת מצביעה עליו. הכנה, פעם אחת:

```bash
cd server
npm run setup:test-env                               # מוסיף ל-.env את ערכי TEST_* האקראיים, בלי להדפיס אותם
cd ..
docker compose --profile test up -d --wait db_test   # מסד helpdesk_test בפורט 55433
cd server
npx playwright install chromium                      # רק לבדיקת הדפדפן
```

| פקודה (בתיקייה `server`) | מה בודקת |
|---|---|
| `npm run test:integration` | כל בדיקות האינטגרציה (61): הרשאות, משתמשים, פניות, קליטה, תור שליחה, AI ולוגים. מפעילה שרת בדיקות על 3101 |
| `npm run test:authorization` | רק בדיקות ההרשאות |
| `npm run test:e2e` | Playwright (4 תרחישים): API על 3101, לקוח על 5174, worker. דוח ב-`playwright-report/`, ובכשל trace ב-`test-results/e2e-artifacts/` |
| `npm run test:auth-wiring`, `npm run test:auth-smoke` | בדיקות מהירות מול שרת הפיתוח שרץ (3001) |
| `npm run typecheck` (שרת), `npm run build` ו-`npm run lint` (לקוח) | בדיקות סטטיות |

פורט בדיקה תפוס עוצר את הריצה עם שגיאה. הבדיקות לא משתמשות בשירות שכבר רץ. התוצאות האחרונות: [docs/acceptance-report.md](docs/acceptance-report.md).

## גיבוי ושחזור

```bash
# גיבוי
docker exec solaris-helpdesk-db pg_dump -U helpdesk -d helpdesk -Fc -f /tmp/helpdesk.dump
docker cp solaris-helpdesk-db:/tmp/helpdesk.dump ./helpdesk.dump

# שחזור למסד חדש
docker cp ./helpdesk.dump solaris-helpdesk-db:/tmp/helpdesk.dump
docker exec solaris-helpdesk-db createdb -U helpdesk helpdesk_restored
docker exec solaris-helpdesk-db pg_restore -U helpdesk -d helpdesk_restored --no-owner /tmp/helpdesk.dump
```

- **שימוש במסד ששוחזר:** מעדכנים את `DATABASE_URL` לשם המסד החדש.
- **בדיקה שבוצעה:** אותו תהליך הורץ ב-2026-12-22, והספירות במסד ששוחזר היו זהות למקור. ראו [docs/acceptance-report.md](docs/acceptance-report.md).
- **בגיט Bash ב-Windows:** מוסיפים `MSYS_NO_PATHCONV=1` לפני פקודות `docker exec` שיש בהן נתיב `/tmp`.
- **קובץ הגיבוי** מכיל נתונים אישיים וגיבובי סיסמאות. לא מכניסים אותו ל-Git.

## פריסה (לא בוצעה; מה שיידרש)

- HTTPS מול השרת והלקוח. `BETTER_AUTH_URL` ו-`CLIENT_ORIGIN` בכתובות https, כדי שהעוגייה תסומן `Secure`.
- קובץ env נפרד לפרודקשן, עם `BETTER_AUTH_SECRET` חדש, סיסמת מסד אחרת ו-`NODE_ENV=production`. הקובץ לא נכנס למאגר.
- `npx prisma migrate deploy` לפני העלאת הגרסה. `npm run build`, ואז `npm start` ו-`npm run start:worker` כשני תהליכים.
- הגבלת קצב כניסות (ב-Better Auth היא פעילה כברירת מחדל רק ב-production), ובדיקה שלה.
- ספק דואר אמיתי ומודל AI אמיתי דורשים מתאם חדש ומפתחות. לא מומשו.

## הרשאות Claude Code בפרויקט

הקובץ [.claude/settings.json](.claude/settings.json) נכנס למאגר, וההרשאות שלו נפרדות מהרשאות המשתמשים של Helpdesk:
- **חסום:** קריאת `.env` וקובצי גיבוי (`*.dump`), `docker compose down -v` (מוחק את נתוני המסד), `prisma migrate reset`, `git push --force`, ומחיקה או הזזה של תגיות.
- **דורש אישור בכל פעם:** `git push`, `git tag` ו-`docker compose down`.

הסקריפטים קוראים את `.env` בזמן ריצה ומדפיסים רק שמות משתנים ותוצאות, כך שהסוכן לא צריך לראות את הערכים.

## עבודה עם Claude Code: שתי דוגמאות לביקורת על תוצר הסוכן

### דוגמה 1 (הרשאות): הגנת Origin שכבתה בבדיקות

- **מה הוצע:**
  - הסוכן רשם את נתיבי Better Auth לפני ה-middleware שלנו שבודק `Origin`.
  - ההנחה הייתה שההגנה המובנית של Better Auth (`trustedOrigins`) מספיקה לנתיבי הכניסה.
- **מה בדקנו:**
  - בדיקת האינטגרציה "a foreign or missing Origin is rejected" נכשלה: כניסה עם `Origin: https://evil.example` החזירה 200 וקבעה עוגייה.
  - ההסבר הראשון של הסוכן היה ש-Better Auth מדלג על בקשה בלי עוגייה. כשהשווינו לאותה בקשה מול שרת הפיתוח, היא החזירה 403, כך שההסבר לא התאים.
  - בקוד של הספרייה מצאנו את הסיבה האמיתית: `skipOriginCheck` הוא `true` כש-`NODE_ENV=test`.
- **מה שינינו:**
  - `requireTrustedOrigin` עבר לפני נתיבי Better Auth.
  - נוסף `advanced: { disableOriginCheck: false }`.
  - ההסבר בקוד ובביקורת תוקן.
- **למה:** הבדיקות צריכות לבדוק את אותה הגנה שרצה בפועל. ההגנה לא צריכה להיות תלויה בהגדרת סביבה אחת שאפשר לטעות בה. וגם: הסבר של הסוכן לא נכנס לתיעוד לפני שהוא נבדק מול הקוד.

### דוגמה 2 (תהליך ובדיקות): "SERVER_OK" שהודפס אחרי כשל

- **מה הוצע:** לפני יצירת התגית `assignment-1`, הסוכן בדק עותק נקי בפקודה אחת ארוכה: `npm ci`, ואחריו typecheck, build והדפסת `SERVER_OK`.
- **מה בדקנו:**
  - קראנו את כל הפלט ולא רק את השורה האחרונה.
  - `npm ci` נכשל, כי בעותק הנקי לא היה `.env` (שלב ה-`postinstall` של Prisma צריך אותו). הפקודה בכל זאת המשיכה והדפיסה `SERVER_OK`.
- **מה שינינו:**
  - יצרנו `.env` מ-`.env.example`, כמו שה-README מורה.
  - הרצנו כל שלב בנפרד ובדקנו את קוד היציאה שלו. כל השלבים יצאו עם 0, ורק אז נוצרה התגית.
- **למה:** הודעת הצלחה בסוף פקודה משורשרת לא מוכיחה שכל השלבים הצליחו.
- **מה זה שינה בבדיקות של מטלה 2:**
  - סקריפטי הבדיקה מחזירים קוד יציאה של כשל.
  - כל שירות בדיקה מחכה לסימן מוכנות אמיתי (`health`, `WORKER_READY`).
  - פורט תפוס הוא שגיאה ולא "הצלחה" מול שירות אחר.

## מטלה 1 (ארכיון)

הראיות של מטלה 1 נשמרות בתגית `assignment-1`: [docs/db-check.md](docs/db-check.md), [docs/prisma-check.md](docs/prisma-check.md), [docs/notifier.md](docs/notifier.md). צילומי המסך [docs/client-home.png](docs/client-home.png) ו-[docs/client-health.png](docs/client-health.png) הם ממטלה 1. במטלה 2 מסך הפתיחה הוחלף בלוח הבקרה.

Notifier (`claude-notifications-go` 1.51.5) נשאר כלי עזר למפתח ולא הותקן מחדש.

## תקלות ידועות ומה לא נבדק

- צילומי Data Grid: טרם צולמו ([docs/data-grid.md](docs/data-grid.md)).
- Snyk לא הורץ, כי הכלי לא זמין במחשב הפיתוח.
- `npm audit` בשרת: 4 התראות בחומרה גבוהה בתלויות של Prisma ו-Better Auth (`effect`, `mysql2`). התיקון המוצע מוריד ל-Prisma 6 ולכן לא בוצע. פירוט ב-[docs/auth-security-audit.md](docs/auth-security-audit.md).
- מצבי טעינה, ריק ושגיאה במסכים קיימים, אבל לא נבדקו בבדיקה אוטומטית.
- `npm run lint` בלקוח: 5 אזהרות סגנון (`set-state-in-effect`, `only-export-components`), בלי שגיאות.
- במחשב הפיתוח הפורטים 5432 ו-5173 עלולים להיות תפוסים. לכן המסד על 5433, ושירותי הבדיקה על פורטים נפרדים.
