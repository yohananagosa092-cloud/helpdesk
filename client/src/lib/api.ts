// שגיאה מהשרת, עם קוד HTTP, כדי שהמסכים יוכלו להגיב לפיו (למשל 401 או 403)
export class ApiError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

// קריאה ל-API של השרת עם העוגייה של ההתחברות. מחזירה JSON או זורקת ApiError
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init.headers },
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    // 401 באמצע עבודה = ההתחברות פגה או בוטלה. מודיעים לאפליקציה כדי שתחזיר למסך הכניסה
    if (res.status === 401 && path !== '/api/me') window.dispatchEvent(new Event('auth:expired'))
    throw new ApiError(res.status, data?.message ?? `שגיאה ${res.status}`, data?.error)
  }
  return data as T
}
