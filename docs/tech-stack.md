# Tech Stack – Helpdesk

> הערה: קובץ זה שוחזר מתוך תיאור המטלה (הקובץ המקורי לא היה מצורף). הגרסאות הן אלה שהותקנו בפועל בפרויקט.

## לקוח (`client/`)
| רכיב | בחירה | גרסה |
|---|---|---|
| ספריית UI | React | 19.3 |
| שפה | TypeScript | 7.0 |
| כלי בנייה | Vite | 8.4 |
| עיצוב | Tailwind CSS (דרך `@tailwindcss/vite`) | 4.3 |
| ניווט | React Router | 8.5 |

הלקוח הוא יישום לדפדפן. קריאות ל־`/api/*` מועברות (proxy) לשרת בזמן פיתוח.

## שרת (`server/`)
| רכיב | בחירה | גרסה |
|---|---|---|
| זמן ריצה | Node.js | 24.19 |
| מסגרת | Express | 5.3 |
| שפה | TypeScript (מורץ עם `tsx`) | 7.0 |
| ORM | Prisma + `@prisma/adapter-pg` | 7.10 |
| משתני סביבה | dotenv | 18 |

## מסד נתונים
| רכיב | בחירה |
|---|---|
| מסד | PostgreSQL 17 (תמונת Docker `postgres:17-alpine`) |
| הרצה | Docker Compose (`compose.yaml`), נפח אחסון מתמשך `helpdesk-pgdata` |
| שם המסד | `helpdesk` |
| פורט | 5432 |

## כלי פיתוח
- Git + GitHub לניהול גרסאות.
- Claude Code כסוכן קוד (הוראות ב־`CLAUDE.md`).
- Agent Notifications ("Notifier") – התראות למפתח כש־Claude Code מסיים משימה או מחכה לאישור.
