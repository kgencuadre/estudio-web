import { useEffect, useRef } from 'react';
import { Button } from '../../ui/Button';
import { Adjunto } from './Adjunto';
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
      {messages.map((message, index) => {
        const mine = message.role === 'user';
        const quoted = message.reply_to_id ? messages.find((other) => other.id === message.reply_to_id) : undefined;
        return (
          <div key={message.id ?? index} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
            <div className={`${BUBBLE} ${mine ? MINE : THEIRS}`}>
              {message.meta?.forwarded && <span className="mb-1 block text-xs italic">Reenviado</span>}
              {message.reply_to_id && (
                <span data-cita className="mb-1 line-clamp-2 rounded-md border-l-4 border-current bg-black/10 px-2 py-1 text-xs">{quoted?.content || 'Mensaje anterior'}</span>
              )}
              {message.attachment_url && <Adjunto url={message.attachment_url} type={message.attachment_type} name={message.meta?.name} imageClass={PHOTO} />}
              {message.content}
            </div>
            {message.meta?.reaction && <span data-reaccion className="-mt-1 rounded-full border border-ui-border bg-ui-surface px-2 py-0.5">{message.meta.reaction}</span>}
          </div>
        );
      })}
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
