import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { z } from 'zod'

// שגיאה עסקית עם קוד HTTP. הנתיבים זורקים אותה, ו-errorHandler הופך אותה לתשובת JSON
export class HttpError extends Error {
  status: number
  code: string
  details?: unknown
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

// עוטף נתיב async כך ששגיאה תגיע ל-errorHandler במקום לקרוס
export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next)
  }
}

// בודק קלט מול schema של Zod. קלט לא תקין מחזיר 400 עם רשימת השדות הבעייתיים (בלי ערכים)
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data)
  if (!result.success) {
    const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    throw new HttpError(400, 'INVALID_INPUT', 'הקלט לא תקין', fields)
  }
  return result.data
}

// בודק שמזהה בנתיב הוא מספר שלם חיובי, אחרת 400
export function parseId(value: unknown): number {
  const id = Number(value)
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'INVALID_ID', 'מזהה לא תקין')
  return id
}

// האם שגיאת Prisma היא הפרת ייחודיות (P2002)
export function isUniqueViolation(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === 'P2002'
}
