import { useEffect, useRef } from 'react';
import { Button } from '../../ui/Button';
import type { ChatMessage, Pending } from './useChat';

const BUBBLE = 'max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 leading-relaxed';
const MINE = 'bg-ui-brand font-medium text-ui-on-brand';
const THEIRS = 'bg-ui-surface-2 text-ui-text';
const PHOTO = 'mb-1 max-h-52 rounded-xl object-contain';

interface Props { messages: ChatMessage[]; pending: Pending | null; loadingLabel: string; onRetry: () => void }

export function ChatMessages({ messages, pending, loadingLabel, onRetry }: Props) {
  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length, pending]);

  return (
    <div role="log" aria-live="polite" aria-relevant="additions" aria-label="Mensajes del chat" tabIndex={0} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3.5 text-sm">
      {messages.map((message, index) => (
        <div key={message.id ?? index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
          <div className={`${BUBBLE} ${message.role === 'user' ? MINE : THEIRS}`}>
            {message.attachment_url && <a href={message.attachment_url} target="_blank" rel="noreferrer"><img src={message.attachment_url} alt="Imagen compartida" loading="lazy" className={PHOTO} /></a>}
            {message.content}
          </div>
        </div>
      ))}
      {pending && (
        <div className="flex flex-col items-end gap-1">
          <div className={`${BUBBLE} ${MINE}`}>
            {pending.preview && <img src={pending.preview} alt="Imagen por enviar" className={PHOTO} />}
            {pending.text}
          </div>
          {pending.error ? (
            <div role="alert" className="flex flex-wrap items-center justify-end gap-2 text-ui-danger">
              {pending.error}<Button variant="secondary" onClick={onRetry}>Reintentar</Button>
            </div>
          ) : (
            <p className="text-xs text-ui-muted">{pending.file ? 'Enviando foto…' : loadingLabel}</p>
          )}
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}
