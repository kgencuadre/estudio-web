import { useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../../api';
import { compressChatImage } from '../../utils/chatImage';
import { forgetChatSession, getChatSession } from '../../utils/chatSession';

export interface ChatMessage { id?: number; role: 'user' | 'assistant'; content: string; attachment_url?: string; attachment_type?: string; reply_to_id?: number | null; meta?: { name?: string; reaction?: string; forwarded?: boolean } }
/** Lo que la persona envió y el servidor todavía no confirmó. */
export interface Pending { text?: string; file?: File; preview?: string; error?: string }

const PHONE_KEY = 'studio_chat_phone';
const REFRESH_MS = 1500;

function readSavedPhone(): string {
  try {
    return window.localStorage.getItem(PHONE_KEY) || '';
  } catch {
    return '';
  }
}

function savePhone(phone: string) {
  try {
    if (phone) window.localStorage.setItem(PHONE_KEY, phone);
    else window.localStorage.removeItem(PHONE_KEY);
  } catch {
    // El chat sigue funcionando aunque el navegador no permita guardar.
  }
}

const forgetIfExpired = (cause: unknown) => {
  if (cause instanceof ApiError && cause.status === 404) forgetChatSession();
};

async function post(item: Pending, phone: string) {
  const sessionId = await getChatSession();
  if (!item.file) {
    await apiFetch('/api/chat', { method: 'POST', body: JSON.stringify({ session_id: sessionId, message: item.text, phone }) });
    return;
  }
  const form = new FormData();
  form.append('image', await compressChatImage(item.file));
  form.append('phone', phone);
  await apiFetch(`/api/chat/${sessionId}/image`, { method: 'POST', body: form });
}

export function useChat(open: boolean, greeting: string, errorMessage: string) {
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [phone, setPhone] = useState(readSavedPhone);
  const sending = pending !== null && !pending.error;

  const refresh = async () => {
    try {
      const sessionId = await getChatSession();
      const data = await apiFetch<{ messages: ChatMessage[] } | null>(`/api/chat/${sessionId}`);
      if (data?.messages) setHistory(data.messages);
    } catch (cause) {
      forgetIfExpired(cause); // el siguiente ciclo vuelve a intentarlo
    }
  };

  useEffect(() => savePhone(phone), [phone]);
  useEffect(() => {
    if (!open) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [open]);
  useEffect(() => {
    const url = pending?.preview;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [pending?.preview]);

  const send = async (item: Pending) => {
    setPending({ ...item, error: undefined });
    try {
      await post(item, phone);
      await refresh();
      setPending(null);
    } catch (cause) {
      forgetIfExpired(cause);
      const detail = item.file && cause instanceof Error ? cause.message : errorMessage;
      setPending({ ...item, error: detail });
    }
  };

  return {
    messages: history.length ? history : [{ role: 'assistant' as const, content: greeting }],
    pending,
    sending,
    phone,
    setPhone,
    sendText: (text: string) => send({ text }),
    sendImage: (file: File) => send({ file, preview: URL.createObjectURL(file) }),
    retry: () => (pending ? send(pending) : undefined),
  };
}
