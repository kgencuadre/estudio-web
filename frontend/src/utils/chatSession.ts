import { apiFetch } from '../api';

const SESSION_KEY = 'studio_chat_session';
let current = '';
let pending: Promise<string> | null = null;

function readSaved(): string {
  try {
    const saved = window.localStorage.getItem(SESSION_KEY) || '';
    // Las sesiones antiguas no llevaban firma y el servidor ya no las acepta.
    return saved.includes('.') ? saved : '';
  } catch {
    return '';
  }
}

function save(token: string): void {
  current = token;
  try {
    if (token) window.localStorage.setItem(SESSION_KEY, token);
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Sin almacenamiento del navegador la sesión dura hasta recargar.
  }
}

/** Sesión firmada de este visitante; se pide al servidor la primera vez. */
export function getChatSession(): Promise<string> {
  const saved = current || readSaved();
  if (saved) return Promise.resolve(saved);
  pending ??= apiFetch<{ session_id: string }>('/api/chat/session', { method: 'POST' })
    .then(({ session_id }) => {
      save(session_id);
      return session_id;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

export function forgetChatSession(): void {
  save('');
}
