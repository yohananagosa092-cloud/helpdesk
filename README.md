# Helpdesk – מטלה 1: הקמת תשתית הפרויקט

**קורס:** פיתוח אפליקציות סלולריות, ד"ר פאול אברהמי
**מגישה:** יסכה נגוסה

מערכת לניהול פניות תמיכה – שלב 1 (Project Setup): לקוח React, שרת Express, PostgreSQL ב־Docker, Prisma, ו־Notifier למפתח.

## מבנה המאגר
```
client/      לקוח React + TypeScript (Vite, Tailwind CSS, React Router)
server/      שרת Node.js + Express + TypeScript + Prisma
compose.yaml PostgreSQL 17 ב־Docker עם נפח אחסון מתמשך
project-scope.md, tech-stack.md, implementation-plan.md   שלושת קובצי הבסיס של המטלה
docs/        צילומי מסך ותוצאות בדיקה
scripts/     verify-docker.ps1 – בדיקת Docker מלאה בפקודה אחת
CLAUDE.md    מבנה הפרויקט ופקודות ההפעלה עבור Claude Code
```

## דרישות התקנה וגרסאות
| כלי | גרסה שנבדקה |
|---|---|
| Node.js | 24.19 |
| npm | 11.17 |
| Docker Desktop | Docker Engine 29.9.3, Docker Compose 5.7.1 (על WSL 2) |
| Git | 2.55 |

ספריות עיקריות: React 19.3, Vite 8.4, Tailwind CSS 4.3, React Router 8.5, Express 5.3, Prisma 7.10, PostgreSQL 17 (`postgres:17-alpine`). קובצי הנעילה: `client/package-lock.json`, `server/package-lock.json`.

## הפעלה מעותק נקי
```bash
git clone https://github.com/yohananagosa092-cloud/helpdesk.git
cd helpdesk

# 1) מסד הנתונים ב-Docker
cp server/.env.example server/.env
docker compose --env-file server/.env up -d --wait   # מסד helpdesk, פורט 5432, נפח helpdesk-pgdata

# 2) שרת
cd server
npm install
npx prisma generate
npx prisma migrate deploy       # מריץ את המיגרציה prisma/migrations/*_init
npm run db:check                # כותב רשומת דוגמה וקורא אותה בחזרה
npm run dev                     # http://localhost:3000

# 3) לקוח (בטרמינל שני)
cd client
npm install
npm run dev                     # http://localhost:5173
```

## כתובות
| רכיב | כתובת |
|---|---|
| לקוח | http://localhost:5173 (מסך פתיחה) , http://localhost:5173/db-check (בדיקת מסד; עם `?run=1` הבדיקה רצה מיד בטעינה) |
| שרת | http://localhost:3000/api/health , `POST /api/db-check` , `GET /api/tickets` |
| PostgreSQL | `localhost:5432`, מסד `helpdesk`, משתמש `helpdesk`, סיסמה ב־`server/.env` |

## פרטי החיבור למסד (Docker)
- תמונה: `postgres:17-alpine`
- פורט: 5432 (ניתן לשינוי ב־`POSTGRES_PORT`)
- נפח מתמשך: `helpdesk-pgdata` – הנתונים נשמרים גם אחרי `docker compose down` והפעלה מחדש. מחיקה רק עם `docker compose down -v`.
- מחרוזת חיבור (Prisma): `DATABASE_URL` ב־`server/.env`, דוגמה ב־`server/.env.example`.

בדיקת שמירת נתונים: הריצו `npm run db:check` פעמיים עם `docker compose down` ו־`docker compose up -d` ביניהן – המונה `Tickets in the database now` ממשיך לעלות, כלומר הרשומה הקודמת נשמרה.

## תפקיד כל רכיב
| רכיב | תפקיד |
|---|---|
| `client/` (React + Vite) | הממשק בדפדפן. Vite מריץ את שרת הפיתוח בפורט 5173 ומעביר כל בקשה ל־`/api` לשרת (proxy), כך שאין בעיית CORS. |
| Tailwind CSS | עיצוב בעזרת מחלקות מוכנות ישירות ב־JSX. |
| React Router | ניווט בין המסכים `/` ו־`/db-check` בלי טעינה מחדש של הדף. |
| `server/` (Express) | שרת ה־API בפורט 3000. מקבל בקשות מהלקוח ומדבר עם מסד הנתונים. |
| Prisma | שכבת הגישה למסד: הסכמה מגדירה את הטבלאות, המיגרציה יוצרת אותן, ו־Prisma Client נותן פונקציות מוקלדות כמו `prisma.ticket.create`. |
| PostgreSQL ב־Docker | מסד הנתונים עצמו. רץ במכל לפי `compose.yaml`, והנתונים נשמרים בנפח `helpdesk-pgdata` ולכן לא נמחקים כשהמכל נעצר. |
| `.env` / `.env.example` | פרטי החיבור והסיסמה. `.env` נשאר רק במחשב (ב־`.gitignore`), ו־`.env.example` במאגר עם ערכי דוגמה. |
| Notifier | כלי עזר למפתח: התראה בשולחן העבודה כש־Claude Code מסיים משימה או מחכה לאישור. |

## Prisma
- סכמה: `server/prisma/schema.prisma` – מודל `Ticket` עם הסטטוסים והקטגוריות מתוך `project-scope.md`:
  - `TicketStatus`: `OPEN`, `RESOLVED`, `CLOSED`
  - `TicketCategory`: `GENERAL_QUESTION`, `TECHNICAL_QUESTION`, `REFUND_REQUEST`
- מיגרציות:
  - `server/prisma/migrations/20261129200000_init` – יצירת הטבלה `Ticket` (נוצרה עם `prisma migrate diff --from-empty --to-schema`).
  - `server/prisma/migrations/20261130000000_match_project_scope` – התאמת הסטטוסים והקטגוריות לקובץ `project-scope.md`, עם המרת השורות הקיימות לערכים החדשים.
- בדיקת סטייה: `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` מחזיר "No difference detected", כלומר המסד זהה לסכמה.
- קוד הבדיקה: `server/src/db-check.ts` (מריצים `npm run db:check`) ו־`server/src/tickets.ts`; אותו קוד מופעל גם מהמסך "בדיקת מסד נתונים" בלקוח.

## Notifier (Agent Notifications)
הכלי: [777genius/agent-notifications](https://github.com/777genius/agent-notifications) – התראות שולחן עבודה ל־Claude Code (Windows/macOS/Linux).

**מה הותקן:** התוסף `claude-notifications-go` גרסה 1.51.5 (השם הטכני של Agent Notifications ב־Claude Code).

**התקנה שבוצעה בפועל (PowerShell ב־Windows):**
```powershell
& "$env:USERPROFILE\.local\bin\claude.exe" plugin marketplace add 777genius/agent-notifications
& "$env:USERPROFILE\.local\bin\claude.exe" plugin install claude-notifications-go@claude-notifications-go
```
הנתיב המלא נדרש כי `claude` לא היה מוגדר ב־PATH של הטרמינל. אפשר גם מתוך הצ'אט של Claude Code עם `/plugin marketplace add ...` ו־`/plugin install ...`.

**הפעלה:** מפעילים מחדש את Claude Code (ה־hooks נטענים בתחילת שיחה), ואז מריצים בצ'אט `/claude-notifications-go:init` כדי להוריד את הקובץ הבינארי ל־Windows. הגדרות וצלילים: `/claude-notifications-go:settings`.

**איך זה עובד:** התוסף נרשם ל־hooks של Claude Code ומציג התראת Windows כשאחד מהם מופעל.

| אירוע ב־Claude Code | ה־hook | ההתראה |
|---|---|---|
| סיום משימה שבה נערכו קבצים | `Stop` | ✅ Task Complete |
| בקשת אישור להרצת כלי | `Notification` (`permission_prompt`) | 🔐 Permission Request |
| שאלה למשתמש או תוכנית לאישור | `PreToolUse` (`AskUserQuestion`, `ExitPlanMode`) | ❓ Question / 📋 Plan Ready |
| שגיאת API | `Stop` | 🔴 API Error |

**האירוע שנבדק:** אירוע `PreToolUse` של הכלי `AskUserQuestion`, כלומר מה ש־Claude Code שולח כשהוא שואל את המשתמש שאלה. האירוע נשלח ל־handler של הכלי מ־PowerShell:
```powershell
cd C:\Users\yohan\helpdesk
'{"session_id":"helpdesk-notifier-test","hook_event_name":"PreToolUse","tool_name":"AskUserQuestion","tool_input":{"questions":[{"question":"Helpdesk: Notifier test"}]},"cwd":"C:/Users/yohan/helpdesk"}' | & "$env:USERPROFILE\.claude\plugins\cache\claude-notifications-go\claude-notifications-go\1.51.5\bin\claude-notifications-windows-amd64.exe" handle-hook PreToolUse
```

**התוצאה:** הכלי שלח התראת Windows בשם "❓ Helpdesk: Notifier test" והשמיע את צליל השאלה. ההתראה נכנסה למרכז ההודעות של Windows (Win+N):

![התראת ה־Notifier במרכז ההודעות של Windows](docs/notifier-screenshot.png)

מתוך היומן של הכלי:
```text
Question NOT suppressed (cooldown check passed)
Session name: bold helpdesk, git branch: main, folder: helpdesk
Desktop notification sent via Windows click-to-focus: title=❓ Helpdesk: Notifier test
Detached sound process spawned: ... sounds\question.mp3
=== Hook completed: PreToolUse ===
```
היומן המלא: `docs/test-results/notifier-log.txt`.

## בדיקות לפני הגשה
| # | בדיקה | תוצאה |
|---|---|---|
| 1 | הלקוח והשרת פועלים וקריאה מהלקוח לשרת מחזירה תשובה | ✅ נבדק בדפדפן: מסך הפתיחה מציג "השרת ענה: ok (helpdesk-server)". צילום: `docs/screenshots/01-client-home-calls-server.png` |
| 2 | מסד הנתונים פועל ב־Docker, נגיש לשרת ושומר נתונים אחרי הפעלה מחדש | ✅ המכל `helpdesk-db` (`postgres:17-alpine`) עלה במצב healthy. אחרי `docker compose down` ו־`up` מחדש המונה המשיך מ־5 ל־6, כלומר הרשומות הקודמות נשמרו. השרת הרץ ממשיך לכתוב למסד מהמסך בלקוח. פלט: `docs/test-results/docker-check.txt`, `docs/test-results/docker-run.txt` |
| 3 | המיגרציה פועלת ו־Prisma שומר וקורא רשומה | ✅ `prisma migrate deploy` החיל את שתי המיגרציות על המסד ב־Docker, וגם על מסד ריק חדש (`docs/test-results/fresh-db-migrations.txt`). `npm run db:check` הסתיים ב־`DB CHECK PASSED`. הטבלה נבדקה גם עם `psql` בתוך המכל. צילום מהלקוח: `docs/screenshots/02-client-db-check.png` |
| 4 | Notifier מותקן ומציג התראה | ✅ `claude-notifications-go` 1.51.5 מותקן ומופעל. אירוע `AskUserQuestion` יצר התראת Windows "❓ Helpdesk: Notifier test" עם צליל. צילום: `docs/notifier-screenshot.png`, יומן: `docs/test-results/notifier-log.txt` |
| 5 | הקמה מעותק נקי לפי ההוראות | ✅ המאגר שוכפל מחדש מ־GitHub לתיקייה ריקה: `npm ci` בשני הפרויקטים, `prisma generate`, בדיקת טיפוסים בשרת ו־`npm run build` בלקוח עברו בלי שגיאות. לא נמצא במאגר אף קובץ `.env`. בדיקת Docker מלאה בפקודה אחת: `scripts/verify-docker.ps1` |

### צילומי מסך
![מסך הפתיחה – קריאה לשרת](docs/screenshots/01-client-home-calls-server.png)

![בדיקת מסד הנתונים – כתיבה וקריאה דרך Prisma](docs/screenshots/02-client-db-check.png)

### פלט בדיקת Docker ו־Prisma (מקוצר, מתוך `scripts/verify-docker.ps1`)
```text
Container helpdesk-db Healthy
2 migrations found in prisma/migrations
No pending migrations to apply.
Tickets in the database now: 5
DB CHECK PASSED
## docker compose down  (container removed, volume kept)
Container helpdesk-db Removed
Container helpdesk-db Healthy
Tickets in the database now: 6
DB CHECK PASSED
```
המונה ממשיך לעלות אחרי שהמכל נמחק ונוצר מחדש, כלומר הנתונים נשמרו בנפח `helpdesk-pgdata`.

המיגרציות שהוחלו ושורות הטבלה בתוך המכל (`docker exec helpdesk-db psql -U helpdesk -d helpdesk`):
```text
           migration_name           |          finished_at
------------------------------------+-------------------------------
 20261129200000_init                | 2026-11-29 21:43:58.550089+00
 20261130000000_match_project_scope | 2026-11-30 11:09:06.605771+00

 id |           title            | status |      category      |        createdAt
----+----------------------------+--------+--------------------+-------------------------
  1 | פנייה לדוגמה – בדיקת חיבור | OPEN   | TECHNICAL_QUESTION | 2026-11-29 21:44:00.539
  2 | פנייה לדוגמה – בדיקת חיבור | OPEN   | TECHNICAL_QUESTION | 2026-11-29 21:44:11.915
  ...
  6 | פנייה לדוגמה – בדיקת חיבור | OPEN   | TECHNICAL_QUESTION | 2026-11-30 11:10:30.681
```

## דוגמה לביקורת על הצעת הסוכן
**דוגמה 1 – טענה לא נכונה בתיעוד.** בטיוטה הראשונה של README, Claude Code כתב שההתראה של ה־Notifier "התקבלה" ושצילום המסך מצורף, עוד לפני שהכלי הותקן בכלל.
**מה בדקנו:** השווינו מול המצב בפועל: התוסף לא הופיע ברשימת התוספים, והקובץ `docs/notifier-screenshot.png` לא היה קיים.
**מה תיקנו:** שינינו את הניסוח לתיאור של מה שצריך לקרות ולא של מה שקרה, וסימנו את הסעיף כלא גמור (commit `471d06e`).
**הנימוק:** תיעוד שמדווח על בדיקה שלא בוצעה מטעה את הבודק, ולכן כל שורה בטבלת הבדיקות מבוססת רק על פלט שנשמר ב־`docs/test-results`.

**דוגמה 2 – סטטוסים וקטגוריות שהסוכן המציא.** קובצי הבסיס לא היו זמינים בתחילת העבודה, ו־Claude Code הגדיר במודל סטטוסים וקטגוריות משלו (`IN_PROGRESS`, `BILLING`, `ACCOUNT` ועוד).
**מה בדקנו:** כשהתקבלו הקבצים המקוריים, השווינו את הסכמה מול `project-scope.md`. שם מוגדרים רק Open, Resolved, Closed, והקטגוריות General Question, Technical Question, Refund Request.
**מה תיקנו:** עדכנו את הסכמה והוספנו מיגרציה שנייה (`20261130000000_match_project_scope`) שממירה גם את השורות הקיימות. לא ערכנו את המיגרציה הראשונה, כי היא כבר הוחלה על המסד.
**הנימוק:** הסכמה צריכה לשקף את דרישות המערכת ולא ניחוש של הסוכן. מיגרציה חדשה, ולא עריכה של מיגרציה קיימת, שומרת על היסטוריה עקבית בכל מסד שכבר הריץ אותה.

**דוגמה 3 – בחירת גרסה.** ההתקנה הראשונית של Prisma הייתה מביאה את `8.0.0-rc`, גרסת מועמד לא יציבה.
**מה תיקנו:** נעלנו ל־`prisma@7` ו־`@prisma/client@7` (7.10.1, הגרסה היציבה האחרונה).
**הנימוק:** בגרסת RC ה־API עשוי להשתנות, והתיעוד וההדרכות לא תואמים לה. בנוסף, `prisma init` יצר תיקיות `.agents/`, `.windsurf/` ו־`skills-lock.json` שאינן שייכות לפרויקט, והסרנו אותן.

## תקלות ידועות / רכיבים שטרם הושלמו
- **Notifier ב־Windows**: ההתקנה נעצרה בהתחלה כי לתיקיית ההגדרות `%APPDATA%\agent-notifications` הייתה הרשאה בירושה לתוכנה אחרת, והכלי מסרב לעבוד כך מטעמי אבטחה. הפתרון היה להסיר את הירושה ולהשאיר הרשאה רק למשתמש, ל־SYSTEM ולמנהלים (`icacls ... /inheritance:r`). ההתראה הראשונה נכנסה למרכז ההודעות בלי חלון קופץ, לפי הגדרות ההתראות של Windows.
- **Notifier, חלק אופציונלי**: הרכיב שמאפשר לסוכן לשלוח התראות יזומות (MCP) לא הושלם ("installation needs inspection"). ההתראות האוטומטיות דרך ה־hooks לא תלויות בו.
- **Docker ב־Windows** דורש WSL 2. במחשב הפיתוח הותקן WSL (`wsl --install`) לפני הרצת המכל.
- **שלבים הבאים**: הזדהות, ניהול משתמשים, ניהול פניות מלא, בינה מלאכותית ודוא"ל לא מומשו, בהתאם למטלה (שלבים 2–8 ב־`implementation-plan.md`).
