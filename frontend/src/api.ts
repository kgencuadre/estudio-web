const TOKEN_KEY = 'studio_admin_token';
const STAFF_KEY = 'studio_admin_atencion';

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly data: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getAdminToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

/** Sesión de un usuario de atención: solo cambia lo que se muestra; el servidor es quien lo impide. */
export function esAtencion(): boolean {
  return localStorage.getItem(STAFF_KEY) === '1';
}

export function setAdminToken(token: string, atencion = false): void {
  localStorage.setItem(TOKEN_KEY, token);
  if (atencion) localStorage.setItem(STAFF_KEY, '1');
  else localStorage.removeItem(STAFF_KEY);
}

export function clearAdminToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(STAFF_KEY);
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
