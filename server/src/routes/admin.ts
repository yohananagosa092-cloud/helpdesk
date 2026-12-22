// נתיבי מנהל בלבד: ניהול משתמשים ותצוגת תקלות בתור השליחה.
// requireAuth נותן 401 בלי התחברות, requireAdmin נותן 403 לנציג. כתיבה מוגנת גם ב-requireTrustedOrigin
import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { asyncHandler, HttpError, parse, parseId } from '../lib/http.js'
import { requireAdmin, requireAuth } from '../middleware/auth.js'
import { AccountError, createStaffAccount } from '../services/accounts.js'
import { requeueOutboxItem } from '../services/outbox.js'
import { createUserSchema, deleteUser, listUsers, listUsersQuery, updateUser, updateUserSchema } from '../services/users.js'

// כל נתיב כאן מקבל את בדיקת ההרשאה בעצמו, כדי שהבדיקה לא תחול על נתיבים של נתבים אחרים
export const adminRouter = Router()

// בודק שמזהה משתמש בנתיב הוא מחרוזת סבירה
function userId(value: unknown): string {
  const parsed = z.string().min(1).max(100).safeParse(value)
  if (!parsed.success) throw new HttpError(400, 'INVALID_ID', 'מזהה לא תקין')
  return parsed.data
}

// רשימת משתמשים
adminRouter.get(
  '/users',
  requireAuth, requireAdmin,
  asyncHandler(async (req, res) => {
    const q = parse(listUsersQuery, req.query)
    res.json(await listUsers(prisma, q.page, q.pageSize))
  }),
)

// יצירת נציג. התפקיד נקבע כאן בשרת (agent), לא מהטופס
adminRouter.post(
  '/users',
  requireAuth, requireAdmin,
  asyncHandler(async (req, res) => {
    const body = parse(createUserSchema, req.body)
    try {
      const user = await createStaffAccount(prisma, { ...body, role: 'agent' })
      res.status(201).json({ user })
    } catch (err) {
      if (err instanceof AccountError) {
        throw new HttpError(err.code === 'EMAIL_TAKEN' ? 409 : 400, err.code, err.message)
      }
      throw err
    }
  }),
)

// עדכון שם ודוא"ל
adminRouter.patch(
  '/users/:id',
  requireAuth, requireAdmin,
  asyncHandler(async (req, res) => {
    const body = parse(updateUserSchema, req.body)
    res.json({ user: await updateUser(prisma, userId(req.params.id), body) })
  }),
)

// מחיקה מבוקרת
adminRouter.delete(
  '/users/:id',
  requireAuth, requireAdmin,
  asyncHandler(async (req, res) => {
    res.json(await deleteUser(prisma, userId(req.params.id), req.staff!.id))
  }),
)

// פריטי תור שנכשלו או שתוצאתם לא ידועה. בלי גוף ההודעה, רק מה שצריך כדי לטפל
adminRouter.get(
  '/admin/outbox',
  requireAuth, requireAdmin,
  asyncHandler(async (_req, res) => {
    const items = await prisma.outbox.findMany({
      where: { status: { in: ['failed', 'unknown'] } },
      orderBy: { id: 'desc' },
      take: 100,
      select: {
        id: true,
        status: true,
        attempts: true,
        lastError: true,
        updatedAt: true,
        message: { select: { id: true, ticketId: true, toEmail: true, subject: true } },
      },
    })
    res.json({ items })
  }),
)

// החזרת פריט לתור אחרי בדיקה ידנית של המנהל
adminRouter.post(
  '/admin/outbox/:id/requeue',
  requireAuth, requireAdmin,
  asyncHandler(async (req, res) => {
    const result = await requeueOutboxItem(prisma, parseId(req.params.id), req.staff!.id)
    if (!result) throw new HttpError(404, 'OUTBOX_NOT_FOUND', 'הפריט לא נמצא')
    if (result.conflict) throw new HttpError(409, 'OUTBOX_NOT_RETRYABLE', `אפשר להחזיר לתור רק פריט שנכשל או שתוצאתו לא ידועה (כרגע: ${result.status})`)
    res.json(result)
  }),
)
