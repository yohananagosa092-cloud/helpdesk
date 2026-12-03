# בדיקת PostgreSQL ב-Docker (סעיף 2)

תאריך הבדיקה: 2026-12-03

## פרטי המסד

| פרט | ערך |
|---|---|
| תמונה | `postgres:17-alpine` (גרסת השרת בפועל: 17.12) |
| שם המכל | `solaris-helpdesk-db` |
| פורט במחשב | `5433` (ממופה לפורט 5432 בתוך המכל) |
| שם המסד | `helpdesk` |
| משתמש | `helpdesk` |
| סיסמה | מתוך `.env` (לא נשמרת ב-Git) |
| אחסון מתמשך | volume בשם `solaris-os_helpdesk-pgdata` |
| כתובת חיבור | `postgresql://helpdesk:<password>@localhost:5433/helpdesk?schema=public` |

פורט 5433 ולא 5432: במחשב הפיתוח פורט 5432 כבר תפוס על ידי מכל אחר.

## בדיקת שמירת נתונים אחרי הפעלה מחדש

הפקודות שהורצו:

```
docker compose up -d
docker exec solaris-helpdesk-db psql -U helpdesk -d helpdesk -c "CREATE TABLE persistence_check (id serial PRIMARY KEY, note text)"
docker exec solaris-helpdesk-db psql -U helpdesk -d helpdesk -c "INSERT INTO persistence_check (note) VALUES ('before restart')"
docker compose down
docker compose up -d
docker exec solaris-helpdesk-db psql -U helpdesk -d helpdesk -c "SELECT id, note FROM persistence_check"
```

התוצאה אחרי ההפעלה מחדש:

```
1|before restart
```

השורה נשמרה, כלומר ה-volume שומר את הנתונים. בסוף הבדיקה טבלת הבדיקה נמחקה (`DROP TABLE persistence_check`) כדי שלא תתנגש במיגרציות של Prisma.
