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
    throw new ApiError(res.status, data?.message ?? `שגיאה ${res.status}`, data?.error)
  }
  return data as T
}
