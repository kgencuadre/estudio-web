const TOKEN_KEY = 'studio_admin_token';

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly data: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getAdminToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearAdminToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  auth = false
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth) {
    const token = getAdminToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
  const resp = await fetch(url, { ...options, headers });
  if (!resp.ok) {
    let detail = `Error ${resp.status}`;
    let data: Record<string, unknown> = {};
    try {
      data = await resp.json();
      detail = typeof data.detail === 'string' ? data.detail : detail;
    } catch {
      // ignore
    }
    throw new ApiError(detail, resp.status, data);
  }
  return resp.json();
}
