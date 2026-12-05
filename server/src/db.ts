import { config } from 'dotenv'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.js'

// טוען את DATABASE_URL מקובץ .env שבתיקייה הראשית
config({ path: '../.env' })

// בודק שהמשתנה קיים, כדי לקבל שגיאה ברורה במקום קריסה לא מובנת
const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is missing. Copy .env.example to .env in the project root.')

// לקוח Prisma אחד לכל השרת, מחובר ל-PostgreSQL דרך המתאם pg
export const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
