# בדיקת Prisma: מיגרציה, כתיבה וקריאה (סעיף 3)

תאריך הבדיקה: 2026-12-05. גרסת Prisma: 7.10.1 (CLI ו-Client), עם המתאם `@prisma/adapter-pg`.

## קבצים

- `server/prisma.config.ts`: מיקום הסכמה והמיגרציות, ו-`DATABASE_URL` ממשתנה סביבה (נטען מ-`.env` בתיקייה הראשית).
- `server/prisma/schema.prisma`: מודל `Ticket` עם הסטטוסים והקטגוריות מ-`project-scope.md`.
- `server/prisma/migrations/20261205180424_init/migration.sql`: המיגרציה שיוצרת את הטבלה.
- `server/src/db.ts`: לקוח Prisma משותף לשרת.
- `server/src/db-check.ts`: קוד הבדיקה, שכותב רשומת דוגמה סינתטית וקורא אותה בחזרה.

## הרצת המיגרציה

```
cd server
npx prisma migrate dev --name init
```

פלט:

```
Datasource "db": PostgreSQL database "helpdesk", schema "public" at "localhost:5433"
Applying migration `20261205180424_init`
Your database is now in sync with your schema.
```

## בדיקת כתיבה וקריאה

```
cd server
npm run db:check
```

פלט (מקוצר):

```
WRITE ok -> { id: 1, subject: 'Sample ticket (synthetic test data)', senderEmail: 'student@example.com', status: 'OPEN', category: 'TECHNICAL_QUESTION', ... }
READ  ok -> { id: 1, subject: 'Sample ticket (synthetic test data)', senderEmail: 'student@example.com', status: 'OPEN', category: 'TECHNICAL_QUESTION', ... }
RESULT: PASS (write + read match)
Total tickets in DB: 1
```

## בדיקה מהדפדפן

המסך "בדיקת חיבור" (`/health`) בלקוח קורא ל-`GET /api/db-status`, והשרת מחזיר דרך Prisma את מספר הפניות ואת הפנייה האחרונה:

```
{"database":"connected","ticketCount":1,"latestTicket":{"id":1,"subject":"Sample ticket (synthetic test data)", ...}}
```
