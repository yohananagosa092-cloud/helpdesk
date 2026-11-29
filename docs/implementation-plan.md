# Implementation Plan – Helpdesk

> הערה: קובץ זה שוחזר מתוך תיאור המטלה (הקובץ המקורי לא היה מצורף). שלב 1 מסומן לפי מה שבוצע ונבדק בפועל.

## Phase 1 – Project Setup (מטלה 1)
- [x] מאגר Git אחד עם תיקיות `client/` ו־`server/`, `.gitignore`.
- [x] לקוח React + TypeScript (Vite) עם Tailwind CSS ו־React Router.
- [x] שרת Node.js + Express + TypeScript.
- [x] מסך פתיחה בלקוח וקריאה פשוטה לשרת (`GET /api/health`) שמציגה תשובה.
- [x] `compose.yaml` ל־PostgreSQL ב־Docker עם נפח מתמשך, ו־`server/.env.example` (נכתבו; הרצה ב־Docker ראו למטה).
- [x] Prisma בשרת: `DATABASE_URL` ממשתנה סביבה, סכמה עם מודל `Ticket`, מיגרציה `init`.
- [x] קוד בדיקה שכותב רשומת דוגמה וקורא אותה בחזרה (`npm run db:check` ומסך "בדיקת מסד נתונים").
- [ ] Notifier (Agent Notifications) – הוראות ההתקנה ב־README; התקנה וצילום התראה נותרו.
- [x] `CLAUDE.md` עם מבנה הפרויקט ופקודות ההפעלה.
- [x] מיגרציה, כתיבה, קריאה ושמירה אחרי הפעלה מחדש נבדקו מול PostgreSQL מקומי.
- [ ] אותה בדיקה בתוך Docker (`scripts/verify-docker.ps1`) – ממתינה להתקנת WSL והפעלה מחדש.

## Phase 2 – Authentication & Roles
- הרשמה והתחברות (סיסמה מוצפנת, JWT/Session).
- תפקידים: `CUSTOMER`, `AGENT`, `ADMIN`; מודל `User` ב־Prisma וקשר לפנייה.
- הגנה על נתיבי API לפי תפקיד.

## Phase 3 – Ticket Management
- CRUD מלא לפניות, שיוך לנציג, מעבר סטטוסים לפי הכללים.
- תגובות על פנייה (`Comment`).
- מסכים: רשימת פניות, פנייה בודדת, טופס פתיחה.

## Phase 4 – AI Features
- סיווג אוטומטי לקטגוריה וסיכום הפנייה בעזרת מודל שפה.
- הצעת תשובה לנציג.

## Phase 5 – Email & Polish
- שליחת דוא"ל ללקוח על שינוי סטטוס.
- בדיקות, פריסה (deploy) ותיעוד סופי.
