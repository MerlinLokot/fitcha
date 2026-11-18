/**
 * Обёртка над fetch для всех запросов к /api.
 * - добавляет заголовок с текущим пользователем (временный вход недели 1);
 * - превращает ответ с ошибкой в ApiError с code, message и fields.
 */

const USER_KEY = "fitcha.userId";

export function getUserId(): string | null {
  try {
    return localStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}

export function setUserId(id: string | null) {
  try {
    if (id) localStorage.setItem(USER_KEY, id);
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* localStorage недоступен — просто не запоминаем */
  }
}

/** Ошибка API в едином формате {code, message, fields}. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const userId = getUserId();
  // ВРЕМЕННО: на неделе 2 здесь будет Authorization: Bearer <token>
  if (userId) headers["X-User-Id"] = userId;
  if (init.body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Сервер недоступен. Проверьте, что backend запущен");
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.code ?? "INTERNAL_ERROR",
      data?.message ?? `Ошибка сервера: ${res.status}`,
      data?.fields ?? {},
    );
  }
  return data as T;
}
