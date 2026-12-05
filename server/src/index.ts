import { createApp } from './app.js'

// הפורט של השרת: לוקחים ממשתנה סביבה, ואם אין משתמשים ב-3001
// (משתני הסביבה נטענים מ-.env בקובץ db.ts)
const PORT = Number(process.env.PORT ?? 3001)

// מפעיל את השרת ומאזין לבקשות
createApp().listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})
