# Helpdesk: מערכת לניהול פניות תמיכה

מטלה 1, הקמת תשתית הפרויקט. קורס פיתוח אפליקציות סלולריות, ד״ר פאול אברהמי.

**מגישה:** יסכה נגוסה

בשלב זה הוקמה התשתית בלבד: לקוח React, שרת Express, מסד PostgreSQL ב-Docker, חיבור למסד דרך Prisma, וכלי התראות למפתח (Notifier). שאר יכולות המערכת מתוכננות לשלבים הבאים ב-`implementation-plan.md`.

## תפקיד כל רכיב

| רכיב | תפקיד |
|---|---|
| `client/` (React + TypeScript + Vite) | ממשק המשתמש בדפדפן. Tailwind לעיצוב, React Router לניווט בין מסכים. |
| `server/` (Express + TypeScript) | ה-API. מקבל בקשות מהלקוח ומדבר עם המסד. |
| PostgreSQL ב-Docker | מסד הנתונים `helpdesk`. רץ במכל, והנתונים נשמרים ב-volume. |
| Prisma | שכבת הגישה למסד: סכמה, מיגרציות וקוד TypeScript בטוח לשאילתות. |
| Notifier | כלי עזר למפתח: התראה בשולחן העבודה כש-Claude Code מסיים משימה או מחכה לתשובה. |

## דרישות התקנה וגרסאות

| כלי | גרסה שנבדקה |
|---|---|
| Node.js | 24.19.0 |
| npm | 11.17.0 |
| Docker Desktop | 29.9.3 (Compose v5.7.1). ב-Windows נדרש WSL 2 |
| Git | 2.55.0 |

גרסאות עיקריות בפרויקט (מתוך קובצי הנעילה): React 19.3.1, React Router 8.5.3, Vite 8.4.1, Tailwind CSS 4.3.5, TypeScript 7.0.2, Express 5.3.0, Prisma 7.10.1, PostgreSQL 17.12 (תמונה `postgres:17-alpine`).

## הפעלה מעותק נקי

```bash
git clone <repo-url> helpdesk
cd helpdesk

# 1. משתני סביבה: מעתיקים ומחליפים את change_me בסיסמה (בשני המקומות בקובץ)
cp .env.example .env

# 2. מסד הנתונים
docker compose up -d

# 3. שרת: התקנה (יוצרת גם את לקוח Prisma), מיגרציה, בדיקת כתיבה וקריאה
cd server
npm ci
npx prisma migrate deploy
npm run db:check
npm run dev            # משאירים פתוח

# 4. לקוח (בחלון טרמינל נוסף)
cd client
npm ci
npm run dev
```

## כתובות

| מה | כתובת |
|---|---|
| לקוח | http://localhost:5173 (אם הפורט תפוס, Vite עובר ל-5174 ומציג את הכתובת בטרמינל) |
| מסך בדיקת חיבור | http://localhost:5173/health |
| שרת | http://localhost:3001 |
| נתיבי API | `GET /api/hello`, `GET /api/health`, `GET /api/db-status` |
| PostgreSQL | `localhost:5433`, מסד `helpdesk`, משתמש `helpdesk`, סיסמה מ-`.env` |

הלקוח פונה לשרת דרך proxy של Vite: כל בקשה ל-`/api` מועברת ל-`localhost:3001`.

## צילומי מסך

מסך הפתיחה: הלקוח קורא ל-`GET /api/hello` ומציג את התשובה מהשרת.

![מסך הפתיחה עם התשובה מהשרת](docs/client-home.png)

מסך בדיקת החיבור (`/health`): מצב השרת, ומצב המסד דרך Prisma עם הפנייה האחרונה שנשמרה.

![מסך בדיקת החיבור לשרת ולמסד](docs/client-health.png)

## מסד הנתונים (Docker)

- תמונה: `postgres:17-alpine`, גרסת שרת בפועל 17.12.
- מכל: `solaris-helpdesk-db`. פורט במחשב 5433, ממופה ל-5432 בתוך המכל. נבחר 5433 כי 5432 תפוס במחשב הפיתוח.
- אחסון מתמשך: volume בשם `helpdesk-pgdata`.
- פרטי החיבור נלקחים מ-`.env`. בקובץ `.env.example` יש את שמות המשתנים עם ערכים לדוגמה.

פירוט ובדיקת שמירת הנתונים: [docs/db-check.md](docs/db-check.md).

## Prisma

- סכמה: [server/prisma/schema.prisma](server/prisma/schema.prisma). מודל `Ticket` עם הסטטוסים (Open, Resolved, Closed) והקטגוריות מ-`project-scope.md`.
- מיגרציה: `server/prisma/migrations/20261205180424_init/`.
- קוד הבדיקה: [server/src/db-check.ts](server/src/db-check.ts). כותב פנייה לדוגמה (נתונים מומצאים), קורא אותה בחזרה ומשווה.

פירוט ופלט: [docs/prisma-check.md](docs/prisma-check.md).

## Notifier (Agent Notifications)

הותקן התוסף `claude-notifications-go` גרסה 1.51.5 ל-Claude Code:

```powershell
claude plugin marketplace add 777genius/agent-notifications
claude plugin install claude-notifications-go@claude-notifications-go
claude plugin enable claude-notifications-go@claude-notifications-go
```

אחרי ההתקנה מפעילים מחדש את Claude Code ומריצים בצ'אט `/claude-notifications-go:init`.

האירוע שנבדק: `PreToolUse` של `AskUserQuestion`, כלומר הסוכן שואל שאלה. הכלי הציג התראת Windows בשם "Solaris helpdesk: Notifier test":

![התראת ה-Notifier](docs/notifier-screenshot.png)

הוראות מלאות, האירועים הנתמכים, יומן הבדיקה והתקלה שתוקנה: [docs/notifier.md](docs/notifier.md).

## תוצאות בדיקות ההגשה

כל הבדיקות בוצעו ב-2026-12-05.

| # | בדיקה | תוצאה |
|---|---|---|
| 1 | הלקוח והשרת פועלים, והלקוח מקבל תשובה מהשרת | ✅ מסך הפתיחה מציג "שלום מהשרת! החיבור בין הלקוח לשרת עובד." מ-`GET /api/hello` דרך ה-proxy. `npm run build` בלקוח וב-`typecheck` בשרת עוברים בלי שגיאות. |
| 2 | המסד פועל ב-Docker, נגיש לשרת ושומר נתונים אחרי הפעלה מחדש | ✅ נוצרה שורת בדיקה, בוצע `docker compose down` ואז `up -d`, והשורה נשארה. ראו [docs/db-check.md](docs/db-check.md). |
| 3 | המיגרציה רצה, ו-Prisma שומר וקורא רשומה | ✅ `prisma migrate dev` יצר את הטבלה. `npm run db:check` הדפיס `RESULT: PASS (write + read match)`. ראו [docs/prisma-check.md](docs/prisma-check.md). |
| 4 | Notifier מותקן ומציג התראה מאירוע מתועד | ✅ אירוע `AskUserQuestion` יצר התראת Windows. ראו את הצילום למעלה ואת [docs/notifier.md](docs/notifier.md). |
| 5 | הקמה מעותק נקי לפי ההוראות | ✅ `git clone` לתיקייה חדשה, ואז `npm ci` בשרת ובלקוח (לקוח Prisma נוצר אוטומטית), `prisma migrate deploy`, `npm run db:check` (PASS), build של השרת והלקוח, והפעלת השרת: `/api/hello` ו-`/api/db-status` החזירו תשובה תקינה. בבדיקה זו העותק השתמש במכל המסד שכבר רץ. |

## עבודה עם Claude Code: ביקורת על הצעה של הסוכן

**מה הסוכן עשה:** בהתקנת Prisma, Claude Code הריץ `npm install -D prisma`. הפקודה התקינה את `prisma@8.0.0-rc.39`, כי תגית `latest` של החבילה ב-npm מצביעה כרגע על גרסת RC (גרסה שעוד בבדיקות). באותה התקנה החבילות `@prisma/client` ו-`@prisma/adapter-pg` הותקנו בגרסה היציבה 7.10.1.

**מה בדקנו:** הרצנו `npx prisma --version` והשווינו לגרסאות ב-`package.json`. הכלי (CLI) היה בגרסה 8 RC, והלקוח (Client) בגרסה 7. גם `npm view prisma dist-tags` הראה ש-`latest` הוא `8.0.0-rc.39`, ושהגרסה היציבה האחרונה היא 7.10.1.

**התיקון:** קבענו את כל חבילות Prisma על 7.10.1 (`npm install -D prisma@7.10.1` וכו'), ובדקנו שוב שהגרסאות זהות.

**הנימוק:** CLI ו-Client של Prisma צריכים להיות באותה גרסה, כי הקוד שה-CLI מייצר צריך להתאים לספרייה שרצה בשרת. בנוסף, לא בונים פרויקט שמוגש על גרסת RC שעוד יכולה להשתנות. כדי שזה לא יקרה שוב, הכלל נכתב ב-`CLAUDE.md`.

**עוד תיקונים קטנים מהעבודה:**
- אחרי הוספת Prisma, `tsc` נכשל, כי הקוד ש-Prisma מייצר נמצא מחוץ לתיקייה `src`. עדכנו את `rootDir` ואת `include` ב-`server/tsconfig.json`.
- הסוכן צילם את כל המסך כדי לתעד את ההתראה, והצילום תפס תוכן פרטי מהדפדפן. הצילום נמחק לפני שנשמר במאגר, וצילום ההתראה נעשה ידנית.

## תקלות ידועות ורכיבים שטרם הושלמו

- **Notifier ב-Windows:** הכלי נכשל עם `ConfigPermissionDenied`, כי לתיקייה `AppData` יש הרשאת כתיבה לרכיב sandbox של אפליקציה אחרת. תוקן בלי לשנות הרשאות: הכלי יצר תיקיית הגדרות פרטית ב-`ProgramData`. פירוט ב-[docs/notifier.md](docs/notifier.md).
- **התראות לא קופצות על המסך:** הן נכנסות ישר למרכז ההודעות (Win+N), לפי הגדרות ההתראות של Windows במחשב.
- **פורטים:** 5432 ו-5173 תפוסים במחשב הפיתוח, ולכן המסד רץ על 5433 והלקוח עלה על 5174.
- **`npm audit` בשרת:** 3 התראות בחומרה גבוהה בחבילה `effect`, שנכנסת דרך Prisma CLI (כלי פיתוח). הקוד שלה לא מקבל קלט מבחוץ. התיקון המוצע הוא לרדת ל-Prisma 6, וזה שינוי שובר, ולכן לא בוצע.
- **שלבים הבאים:** הזדהות, ניהול משתמשים, ניהול פניות מלא, בינה מלאכותית, דוא״ל ולוח בקרה לא מומשו. הם מתוכננים לשלבים 2 עד 8 ב-`implementation-plan.md`.
