# Helpdesk – מטלה 1: הקמת תשתית הפרויקט

**קורס:** פיתוח אפליקציות סלולריות, ד"ר פאול אברהמי
**מגישה:** יסכה נגוסה

מערכת לניהול פניות תמיכה – שלב 1 (Project Setup): לקוח React, שרת Express, PostgreSQL ב־Docker, Prisma, ו־Notifier למפתח.

## מבנה המאגר
```
client/      לקוח React + TypeScript (Vite, Tailwind CSS, React Router)
server/      שרת Node.js + Express + TypeScript + Prisma
compose.yaml PostgreSQL 17 ב־Docker עם נפח אחסון מתמשך
docs/        project-scope.md, tech-stack.md, implementation-plan.md
CLAUDE.md    מבנה הפרויקט ופקודות ההפעלה עבור Claude Code
```

## דרישות התקנה וגרסאות
| כלי | גרסה שנבדקה |
|---|---|
| Node.js | 24.19 |
| npm | 11.17 |
| Docker Desktop | 4.x (Docker Compose v2) |
| Git | 2.55 |

ספריות עיקריות: React 19.3, Vite 8.4, Tailwind CSS 4.3, React Router 8.5, Express 5.3, Prisma 7.10, PostgreSQL 17 (`postgres:17-alpine`). קובצי הנעילה: `client/package-lock.json`, `server/package-lock.json`.

## הפעלה מעותק נקי
```bash
git clone <repo-url> helpdesk
cd helpdesk

# 1) מסד הנתונים ב-Docker
cp server/.env.example server/.env
docker compose up -d            # יוצר מסד בשם helpdesk, פורט 5432, נפח helpdesk-pgdata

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
| לקוח | http://localhost:5173 (מסך פתיחה) , http://localhost:5173/db-check (בדיקת מסד) |
| שרת | http://localhost:3000/api/health , `POST /api/db-check` , `GET /api/tickets` |
| PostgreSQL | `localhost:5432`, מסד `helpdesk`, משתמש `helpdesk`, סיסמה ב־`server/.env` |

## פרטי החיבור למסד (Docker)
- תמונה: `postgres:17-alpine`
- פורט: 5432 (ניתן לשינוי ב־`POSTGRES_PORT`)
- נפח מתמשך: `helpdesk-pgdata` – הנתונים נשמרים גם אחרי `docker compose down` והפעלה מחדש. מחיקה רק עם `docker compose down -v`.
- מחרוזת חיבור (Prisma): `DATABASE_URL` ב־`server/.env`, דוגמה ב־`server/.env.example`.

בדיקת שמירת נתונים: הריצו `npm run db:check` פעמיים עם `docker compose down` ו־`docker compose up -d` ביניהן – המונה `Tickets in the database now` ממשיך לעלות, כלומר הרשומה הקודמת נשמרה.

## Prisma
- סכמה: `server/prisma/schema.prisma` – מודל `Ticket` עם `TicketStatus` ו־`TicketCategory`.
- מיגרציה: `server/prisma/migrations/20261129200000_init/migration.sql` (נוצרה עם `prisma migrate diff --from-empty --to-schema`).
- קוד הבדיקה: `server/src/db-check.ts` (מריצים `npm run db:check`) ו־`server/src/tickets.ts`; אותו קוד מופעל גם מהמסך "בדיקת מסד נתונים" בלקוח.

## Notifier (Agent Notifications)
הכלי: [777genius/agent-notifications](https://github.com/777genius/agent-notifications) – התראות שולחן עבודה ל־Claude Code (Windows/macOS/Linux).

התקנה (מתוך הצ'אט של Claude Code, לא מהטרמינל):
```text
/plugin marketplace add 777genius/agent-notifications
/plugin install claude-notifications-go@claude-notifications-go
```
לאחר מכן מפעילים מחדש את Claude Code ומריצים `/claude-notifications-go:init` להורדת הקובץ הבינארי (אפשר גם `/claude-notifications-go:settings` לצלילים).

אירועים נתמכים: סיום משימה (Stop hook), שאלה למשתמש, בקשת הרשאה (`Notification(permission_prompt)`), שגיאת API.

האירוע שנבדק: **סיום משימה** – ביקשנו מ־Claude Code לערוך קובץ, ובסיום התור התקבלה התראת "Task Complete" בשולחן העבודה של Windows. צילום המסך: `docs/notifier-screenshot.png` (ראו "תקלות ידועות").

## בדיקות לפני הגשה
| # | בדיקה | תוצאה |
|---|---|---|
| 1 | הלקוח והשרת פועלים וקריאה מהלקוח לשרת מחזירה תשובה | ✅ `GET /api/health` החזיר `{"status":"ok","service":"helpdesk-server",...}`; הלקוח נבנה (`npm run build`) ומציג את התשובה במסך הפתיחה |
| 2 | מסד הנתונים ב־Docker, נגיש ושומר נתונים אחרי הפעלה מחדש | ⚠️ `compose.yaml` ונפח מתמשך מוכנים; לא נבדק במחשב ההגשה כי Docker Desktop עדיין לא מותקן בו (ראו תקלות ידועות) |
| 3 | המיגרציה פועלת ו־Prisma שומר וקורא רשומה | ⚠️ הסכמה, המיגרציה וקוד הבדיקה מוכנים ועוברים typecheck; הריצה מול המסד תלויה בסעיף 2 |
| 4 | Notifier מותקן ומציג התראה | ⚠️ הוראות ההתקנה מתועדות; הצילום יצורף לאחר ההתקנה |
| 5 | הקמה מעותק נקי לפי ההוראות | ✅ הוראות מלאות למעלה |

## דוגמה לביקורת על הצעת הסוכן
Claude Code הציע להתקין את גרסת ברירת המחדל של Prisma (`npm install prisma`), שהיא כיום `8.0.0-rc` – גרסת מועמד (release candidate) לא יציבה.
**מה תיקנו:** נעלנו ל־`prisma@7` ו־`@prisma/client@7` (7.10.1, הגרסה היציבה האחרונה).
**הנימוק:** פרויקט לימודי צריך גרסה יציבה ומתועדת; ב־RC ה־API עשוי להשתנות וההנחיות באינטרנט לא תואמות. בנוסף, `prisma init` יצר תיקיות `.agents/`, `.windsurf/` ו־`skills-lock.json` שאינן שייכות לפרויקט – הסרנו אותן מהמאגר.

## תקלות ידועות / רכיבים שטרם הושלמו
- **Docker Desktop אינו מותקן במחשב הפיתוח** – לכן בדיקות 2–3 לא הורצו בפועל. להתקנה: `winget install Docker.DockerDesktop`, הפעלה מחדש, ואז הפקודות שבסעיף "הפעלה מעותק נקי".
- **Notifier** – הוראות ההתקנה מתועדות; צילום המסך של ההתראה יתווסף ל־`docs/notifier-screenshot.png`.
- **שלושת קובצי הבסיס** (`docs/*.md`) שוחזרו מתיאור המטלה כי לא היו מצורפים; אם קיימים המקוריים, יש להחליפם.
