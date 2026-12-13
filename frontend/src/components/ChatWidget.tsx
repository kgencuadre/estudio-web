import { useEffect, useRef, useState } from 'react';
import { ExternalLink, ImagePlus, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import { compressChatImage } from '../utils/chatImage';
import { forgetChatSession, getChatSession } from '../utils/chatSession';

interface Msg {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
  attachment_url?: string;
}

const CHAT_PHONE_KEY = 'studio_chat_phone';

function readSavedPhone(): string {
  try {
    return window.localStorage.getItem(CHAT_PHONE_KEY) || '';
  } catch {
    return '';
  }
}

export function ChatWidget({ studioName, fullPage = false, greeting, buttonLabel = 'Asistente de Paquetes', statusLabel = 'En línea · Responde al instante', phoneLabel = 'WhatsApp opcional', phonePlaceholder = 'Tu WhatsApp (opcional, para enviarte info)', inputPlaceholder = 'Pregunta por precios, fechas...', loadingLabel = 'Escribiendo...', errorMessage = 'Hubo un problema al conectar con el asistente. Intenta de nuevo.', sendLabel = 'Enviar mensaje', uploadTitle = 'Enviar imagen (máximo 10 MB antes de comprimir)', fullPageHint = 'Agrega este chat a tu pantalla de inicio desde el menú del navegador.' }: { studioName: string; fullPage?: boolean; greeting?: string; buttonLabel?: string; statusLabel?: string; phoneLabel?: string; phonePlaceholder?: string; inputPlaceholder?: string; loadingLabel?: string; errorMessage?: string; sendLabel?: string; uploadTitle?: string; fullPageHint?: string }) {
  const [open, setOpen] = useState(fullPage);
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'assistant',
      content: greeting || `¡Hola! Soy el asistente de ${studioName}. ¿En qué tipo de sesión estás interesado? Puedo recomendarte paquetes, precios y ayudarte a reservar.`,
    },
  ]);
  useEffect(() => {
    const initialGreeting = greeting || `¡Hola! Soy el asistente de ${studioName}. ¿En qué tipo de sesión estás interesado? Puedo recomendarte paquetes, precios y ayudarte a reservar.`;
    setMessages((current) => current.length === 1 && current[0].role === 'assistant' && current[0].id === undefined
      ? [{ ...current[0], content: initialGreeting }]
      : current);
  }, [greeting, studioName]);
  const [input, setInput] = useState('');
  const [phone, setPhone] = useState(readSavedPhone);
  const [loading, setLoading] = useState(false);
  const [sendingImage, setSendingImage] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const forgetIfExpired = (err: unknown) => {
    if (err instanceof ApiError && err.status === 404) forgetChatSession();
  };
  const refreshHistory = async () => {
    try {
      const sessionId = await getChatSession();
      const history = await apiFetch<{ messages: Msg[] } | null>(`/api/chat/${sessionId}`);
      if (history?.messages) setMessages(history.messages);
    } catch (err) {
      forgetIfExpired(err); // el siguiente ciclo vuelve a intentarlo
    }
  };

  useEffect(() => {
    try {
      if (phone) window.localStorage.setItem(CHAT_PHONE_KEY, phone);
      else window.localStorage.removeItem(CHAT_PHONE_KEY);
    } catch {
      // The chat remains usable when browser storage is disabled.
    }
  }, [phone]);

  useEffect(() => {
    if (!open) return;
    void refreshHistory();
    const timer = window.setInterval(() => void refreshHistory(), 3000);
    return () => window.clearInterval(timer);
  }, [open]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setLoading(true);
    try {
      const sessionId = await getChatSession();
      await apiFetch<{ reply: string }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionId, message: text, phone }),
      });
      await refreshHistory();
    } catch (err) {
      forgetIfExpired(err);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: errorMessage },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const sendImage = async (file?: File) => {
    if (!file || sendingImage) return;
    setSendingImage(true);
    try {
      const compressed = await compressChatImage(file);
      const form = new FormData();
      form.append('image', compressed);
      form.append('phone', phone);
      const sessionId = await getChatSession();
      await apiFetch(`/api/chat/${sessionId}/image`, { method: 'POST', body: form });
      await refreshHistory();
    } catch (err) {
      forgetIfExpired(err);
      window.alert(err instanceof Error ? err.message : 'No se pudo enviar la imagen.');
    } finally {
      setSendingImage(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className={fullPage ? 'h-screen h-[100dvh] w-full bg-zinc-950' : 'pointer-events-auto fixed right-4 bottom-4 z-[60] sm:right-5 sm:bottom-5'}>
      {!open && !fullPage ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex cursor-pointer items-center gap-2 rounded-full bg-amber-400 px-4 py-3 text-sm font-semibold text-zinc-950 shadow-xl shadow-amber-500/25 transition hover:bg-amber-300 sm:px-5 sm:py-3.5"
        >
          <MessageCircle className="h-5 w-5" />
          <span>{buttonLabel}</span>
        </button>
      ) : (
        <div className={`flex flex-col overflow-hidden border-zinc-800 bg-zinc-900 ${fullPage ? 'h-full w-full' : 'h-[min(480px,78vh)] w-[min(360px,calc(100vw-2rem))] rounded-2xl border shadow-2xl'}`}>
          <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <div>
                <p className="text-sm font-semibold text-white">{studioName}</p>
                <p className="text-[11px] text-emerald-400">{statusLabel}</p>
                {fullPage && <p className="mt-0.5 text-[10px] text-zinc-500">{fullPageHint}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!fullPage && <a href="/chat" target="_blank" rel="noopener noreferrer" aria-label="Abrir el chat en una pestaña aparte" title="Abrir en pestaña aparte" className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"><ExternalLink className="h-4 w-4" /></a>}
              {!fullPage && <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar chat" className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"><X className="h-4 w-4" /></button>}
            </div>
          </div>

          <div className="border-b border-zinc-800/80 bg-zinc-900/60 px-3 py-2">
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-label={phoneLabel}
              placeholder={phonePlaceholder}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div role="log" aria-live="polite" aria-relevant="additions" aria-label="Mensajes del chat" className="flex-1 space-y-3 overflow-y-auto p-3.5 text-sm">
            {messages.map((m, i) => (
              <div key={m.id ?? i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-amber-400 text-zinc-950 font-medium'
                      : 'bg-zinc-800 text-zinc-100'
                  }`}
                >
                  {m.attachment_url && <a href={m.attachment_url} target="_blank" rel="noreferrer"><img src={m.attachment_url} alt="Imagen compartida" loading="lazy" className="mb-1 max-h-52 rounded-xl object-contain" /></a>}
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-zinc-800 px-3.5 py-2 text-xs text-zinc-400">{loadingLabel}</div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-zinc-800 bg-zinc-950 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void sendImage(e.target.files?.[0])} />
            <button type="button" title={uploadTitle} aria-label={uploadTitle} disabled={sendingImage || loading} onClick={() => fileRef.current?.click()} className="rounded-xl border border-zinc-800 p-2.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"><ImagePlus className="h-4 w-4" /></button>
            <input
              type="text"
              value={input}
              maxLength={4000}
              onChange={(e) => setInput(e.target.value)}
              aria-label="Escribe tu mensaje"
              placeholder={inputPlaceholder}
              className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label={sendLabel}
              className="rounded-xl bg-amber-400 p-2.5 text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          {sendingImage && <p className="border-t border-zinc-800 bg-zinc-950 px-3 py-1 text-center text-[11px] text-zinc-400">Comprimiendo y enviando imagen…</p>}
        </div>
      )}
    </div>
  );
}
