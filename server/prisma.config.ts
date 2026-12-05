// הגדרות Prisma 7: איפה הסכמה, איפה המיגרציות, ומאיפה לוקחים את כתובת המסד
import { config } from 'dotenv'
import { defineConfig, env } from 'prisma/config'

// טוען את משתני הסביבה מקובץ .env שבתיקייה הראשית של הפרויקט (תיקייה אחת מעל server)
config({ path: '../.env' })

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // DATABASE_URL מגיע ממשתנה סביבה ולא כתוב בקוד
  datasource: { url: env('DATABASE_URL') },
})
