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
  const multipart = init.body instanceof FormData ? init.body : undefined;
  if (!multipart && init.body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? "GET",
      credentials: "same-origin",
      headers,
      body: multipart ?? JSON.stringify(init.body),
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
