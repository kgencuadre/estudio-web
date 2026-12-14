import type { ReactNode, RefObject } from 'react';
import { CheckCheck } from 'lucide-react';
import type { Conversation } from '../../../types';
import { Adjunto } from '../../chat/Adjunto';
import { formatTime } from './comun';
import { useAnteriores } from './useAnteriores';

type Props = { activeConv: Conversation; messagesEndRef: RefObject<HTMLDivElement | null>; children?: ReactNode };

export function Mensajes({ activeConv, messagesEndRef, children }: Props) {
  const { messages, hasMore, loading, error, loadMore } = useAnteriores(activeConv);
  return (
    <div
      data-hilo
      className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4"
      style={{
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.03) 1px, transparent 0)',
        backgroundSize: '20px 20px',
      }}
    >
      {hasMore && (
        <div className="flex flex-col items-center gap-1">
          <button type="button" disabled={loading} onClick={() => void loadMore()} className="min-h-11 rounded-full border border-zinc-700 bg-zinc-900 px-4 text-xs font-semibold text-zinc-300 hover:bg-zinc-800">
            {loading ? 'Cargando…' : 'Ver mensajes anteriores'}
          </button>
          {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
        </div>
      )}
      {messages.map((m) => {
        const isUser = m.role === 'user';
        return (
          <div key={m.id} className={`flex ${isUser ? 'justify-start' : 'justify-end'}`}>
            <div
              className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs shadow-sm sm:text-sm ${
                isUser
                  ? 'rounded-tl-sm bg-zinc-800 text-zinc-100'
                  : activeConv.channel === 'whatsapp'
                  ? 'rounded-tr-sm bg-emerald-700/85 text-white'
                  : activeConv.channel === 'instagram'
                  ? 'rounded-tr-sm bg-pink-600/85 text-white'
                  : 'rounded-tr-sm bg-amber-500/90 text-zinc-950'
              }`}
            >
              {m.attachment_url && <Adjunto url={m.attachment_url} type={m.attachment_type} name={m.meta?.name} imageClass="mb-1 max-h-64 rounded-xl object-contain" />}
              <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
              <div
                className={`mt-1 flex items-center justify-end gap-1 text-xs ${
                  isUser
                    ? 'text-zinc-400'
                    : activeConv.channel === 'whatsapp'
                    ? 'text-emerald-200/80'
                    : activeConv.channel === 'instagram'
                    ? 'text-pink-100/80'
                    : 'text-zinc-900/75'
                }`}
              >
                {!isUser && m.author && <span className="font-semibold">{m.author} ·</span>}
                <span>{formatTime(m.created_at)}</span>
                {!isUser && <CheckCheck className="h-3 w-3" />}
              </div>
            </div>
          </div>
        );
      })}
      {children}
      <div ref={messagesEndRef} />
    </div>
  );
}
