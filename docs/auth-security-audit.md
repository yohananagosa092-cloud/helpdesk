# ביקורת הרשאות ממוקדת (מתכון A27)

תאריך: 2026-12-22. ענף `assignment-2`. הבדיקות רצו מול מסד `helpdesk_test` ושרת בדיקות נפרד (פורט 3101), חוץ מ-`test:auth-wiring` ו-`test:auth-smoke` שרצים מול שרת הפיתוח.

## מה נבדק

| נושא | איך נאכף | בדיקה |
|---|---|---|
| חשבונות ותפקידים | רק `admin` ו-`agent`. הרשמה ציבורית חסומה (`disableSignUp`). מנהל ראשון ונציג נוצרים ב-`seed`, חשבונות נוספים רק דרך `services/accounts.ts` | `authorization.test.ts`: "public sign-up stays blocked" |
| זהות | session במסד, עוגייה HttpOnly, `cookieCache` כבוי. התפקיד נקרא מהמסד בכל בקשה (`requireAuth`) | session שבור, מבוטל ופג נדחים ב-401; שינוי תפקיד במסד משפיע מיד |
| נתיבי מנהל | `requireAuth` ואחריו `requireAdmin` על כל נתיב בנפרד | בלי התחברות: 401; נציג: 403 ושום רשומה לא נכתבת |
| שדה `role` מהלקוח | Better Auth: `input: false`. `POST/PATCH /api/users`: סכמת Zod strict | `role: "admin"` בגוף הבקשה נדחה ב-400; התפקיד לא משתנה |
| Origin / CSRF | `requireTrustedOrigin` על כל בקשת כתיבה תחת `/api`, **כולל** `/api/auth` | Origin זר או חסר: 403, בלי שינוי במסד ובלי עוגייה |
| מחיקת משתמש | חסימת מחיקה עצמית, מנהל אחרון (נעילת `FOR UPDATE`) ומשתמש עם היסטוריה; מחיקת ה-sessions שלו | שני מנהלים מוחקים זה את זה במקביל: נשאר מנהל אחד; העוגייה של חשבון שנמחק מקבלת 401 |
| תוכן מהלקוח (דוא"ל) | מוצג כטקסט ב-React, בלי `innerHTML`. ה-AI לא מקבל כלים, ופלט שלו עובר ולידציה | `ai.test.ts`: הודעה עם `IGNORE ALL PREVIOUS INSTRUCTIONS` ו-HTML לא משנה פנייה, תפקיד או תור |
| לוגים | רק שדות מרשימה סגורה: requestId, ticketId, outboxId, action, result, durationMs, status, code | `zz-logs.test.ts`: אין סיסמאות, סוד, עוגייה או תוכן הודעה בלוגים |

## ממצאים ותיקונים

### ממצא 1 (גבוהה בסביבת הבדיקות, תוקן): הגנת ה-Origin של הכניסה כבתה בבדיקות

- **מה נמצא:** בשרת הבדיקות, `POST /api/auth/sign-in/email` עם `Origin: https://evil.example` החזיר 200 וקבע עוגייה. הבדיקה `a foreign or missing Origin is rejected with 403 before any change` נכשלה בשורה 82 (`actual: 200, expected: 403`). אותה בקשה בדיוק מול שרת הפיתוח החזירה 403 (`test:auth-smoke`).
- **הסיבה:** Better Auth מכבה את בדיקת ה-Origin שלו כש-`NODE_ENV=test` (ב-`better-auth/dist/context/create-context.mjs`: `skipOriginCheck: ... isTest() ? true : false`). שרת הבדיקות רץ עם `NODE_ENV=test`, ונתיבי Better Auth היו רשומים לפני `requireTrustedOrigin` שלנו, ולכן אף שכבה לא בדקה.
- **למה זה חשוב:** בסביבת הפיתוח לא הייתה פרצה. אבל הבדיקות האוטומטיות בדקו מערכת חלשה יותר מזו שרצה בפועל. בפרודקשן, הגדרת סביבה שגויה הייתה מכבה את ההגנה בלי שאף בדיקה תשים לב. ההגנה מונעת מאתר זר להכניס את הדפדפן של נציג לחשבון אחר (login CSRF).
- **התיקון (שתי שכבות):**
  - `server/src/app.ts`: `app.use('/api', requireTrustedOrigin)` עבר לפני `app.all('/api/auth/{*any}', ...)`, כך שההגנה שלנו חלה גם על נתיבי ההזדהות, בלי קשר להגדרות של Better Auth.
  - `server/src/auth.ts`: `advanced: { disableOriginCheck: false }`, כדי ש-Better Auth לא יכבה את הבדיקה שלו גם כש-`NODE_ENV=test`.
- **בדיקה חוזרת:** ראו את סעיף "הרצה אחרונה" למטה.

### ממצא 2 (בינונית, תוקן): `/api/db-status` חשף נתוני פניות בלי התחברות

- **מה נמצא:** הנתיב ממטלה 1 החזיר את הפנייה האחרונה (נושא וכתובת) לכל מי שפנה אליו.
- **התיקון:** נוסף `requireAuth`. בדיקה: `test:auth-smoke` ("db-status without session -> 401").

### ממצא 3 (בינונית, תוקן לפני שהגיע למסד): middleware ברמת router

- **מה נמצא (בקריאת הקוד, לפני הרצה):** בטיוטה ראשונה של `routes/admin.ts`, `router.use(requireAuth, requireAdmin)` היה חל על כל בקשה שעוברת דרך ה-router, גם על נתיבים של router אחר שנרשם אחריו. נציג היה עלול לקבל 403 בנתיבים שמותרים לו.
- **התיקון:** ההגנה עברה לכל נתיב בנפרד. בדיקה: "ticket routes ... are allowed for agent and admin".

### ממצא 4 (נמוכה, תוקן): חיבור שפג באמצע עבודה

- **מה נמצא:** כשה-session פג, המסך הציג "צריך להתחבר" אבל השאיר את המשתמש במסך.
- **התיקון:** `client/src/lib/api.ts` מודיע על 401, ו-`AuthContext` מחזיר למסך הכניסה. אחרי כניסה חוזרים לאותו מסך. בדיקה: Playwright "expired session".

## נשאר פתוח

- **Snyk לא הורץ:** ה-CLI לא מותקן ב-PATH של המחשב, ושרת ה-MCP של Snyk לא התחבר בזמן העבודה.
- **`npm audit` בשרת:** 4 התראות בחומרה גבוהה (`effect`, `mysql2`). הן נכנסות דרך `prisma` ו-`better-auth` (`npm ls mysql2 effect`), לא דרך הקוד שלנו. הפרויקט עובד מול PostgreSQL בלבד. התיקון המוצע (`--force`) מוריד ל-Prisma 6, שינוי שובר, ולכן לא בוצע.
- **הגבלת קצב כניסות:** לא הוגדרה במפורש. ב-Better Auth 1.7.31 ברירת המחדל היא `enabled: options.rateLimit?.enabled ?? isProduction`, כלומר הגבלה רק בסביבת production. לפני פריסה צריך לבדוק אותה.
- **HTTPS:** מקומית העוגייה לא מסומנת `Secure`. בפריסה צריך HTTPS, `BETTER_AUTH_URL` ו-`CLIENT_ORIGIN` בכתובת https, וסוד נפרד.

## הרצה אחרונה (אחרי כל התיקונים, 2026-12-22)

| פקודה | סביבה | תוצאה |
|---|---|---|
| `npm run test:integration` | `helpdesk_test`, שרת 3101, `NODE_ENV=test` | 61/61 |
| `npm run test:e2e` | `helpdesk_test`, שרת 3101, לקוח 5174 | 4/4 |
| `npm run test:auth-wiring` | שרת הפיתוח 3001 | 5/5 |
| `npm run test:auth-smoke` | שרת הפיתוח 3001 | 22/22 |

לא נבדק בנפרד: שכבת ה-Origin של Better Auth לבדה בסביבת הבדיקות. הבדיקות עוברות דרך שתי השכבות יחד, והשכבה שלנו (`requireTrustedOrigin`) חוסמת ראשונה.
