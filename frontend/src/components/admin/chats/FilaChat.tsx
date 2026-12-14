import { Ban, BellOff, Pin, Star } from 'lucide-react';
import type { Conversation } from '../../../types';
import { today } from './sell/useVenta';
import { formatTime, getDisplayName, getInitials, getLabelStyle, isUnread } from './comun';
import { useFallido } from './useEnvios';

type Props = {
  conv: Conversation;
  isSelected: boolean;
  onSelect: (convId: number) => void;
  onToggleStar: (convId: number) => Promise<void>;
};

function Marcas({ conv }: { conv: Conversation }) {
  return (
    <span className="flex shrink-0 items-center gap-1 text-zinc-400">
      {conv.blocked && <Ban role="img" aria-label="Bloqueado" className="h-3.5 w-3.5 text-rose-300" />}
      {conv.muted && <BellOff role="img" aria-label="Silenciado" className="h-3.5 w-3.5" />}
      {conv.pinned && <Pin role="img" aria-label="Fijado" className="h-3.5 w-3.5" />}
      {isUnread(conv) && (
        <span
          data-sin-leer
          role="img"
          aria-label={conv.unread ? `${conv.unread} sin leer` : 'Marcado como no leído'}
          className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold text-zinc-950 ${conv.muted ? 'bg-zinc-400' : 'bg-emerald-400'}`}
        >
          {conv.unread || ''}
        </span>
      )}
    </span>
  );
}

export function FilaChat({ conv, isSelected, onSelect, onToggleStar }: Props) {
  const displayName = getDisplayName(conv);
  const lastMsg = conv.messages[conv.messages.length - 1];
  const unread = isUnread(conv);
  const due = Boolean(conv.follow_up) && conv.follow_up! <= today();
  const failed = useFallido(conv.id);
  return (
    <div
      data-conversacion={conv.id}
      onClick={() => {
        onSelect(conv.id);
      }}
      className={`flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition ${
        isSelected ? 'bg-zinc-800/90' : 'hover:bg-zinc-800/40'
      }`}
    >
      <div className="relative shrink-0">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold ${
            conv.channel === 'whatsapp'
              ? 'bg-emerald-500/20 text-emerald-300'
              : conv.channel === 'instagram'
              ? 'bg-pink-500/20 text-pink-300'
              : 'bg-amber-400/20 text-amber-300'
          }`}
        >
          {getInitials(displayName)}
        </div>
        <span
          className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-zinc-900 ${
            conv.channel === 'whatsapp'
              ? 'bg-emerald-500'
              : conv.channel === 'instagram'
              ? 'bg-pink-500'
              : 'bg-amber-400'
          }`}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            data-abrir
            aria-current={isSelected ? 'true' : undefined}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(conv.id);
            }}
            className="-my-2 inline-flex h-11 min-w-0 flex-1 items-center rounded text-left text-xs font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <span className={`truncate ${unread ? 'font-bold' : ''}`}>{displayName}</span>
          </button>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleStar(conv.id);
              }}
              className="-my-2 inline-flex h-11 w-11 items-center justify-center rounded hover:bg-zinc-700/60"
              title={conv.is_starred ? 'Quitar estrella' : 'Destacar y exportar chat'}
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  conv.is_starred ? 'fill-amber-400 text-amber-400' : 'text-zinc-600 hover:text-amber-300'
                }`}
              />
            </button>
            <span className={`text-xs ${unread ? 'font-semibold text-emerald-300' : 'text-zinc-400'}`}>
              {lastMsg ? formatTime(lastMsg.created_at) : formatTime(conv.updated_at)}
            </span>
          </div>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <p className={`min-w-0 flex-1 truncate text-xs ${unread ? 'text-zinc-100' : 'text-zinc-400'}`}>
            {lastMsg ? `${lastMsg.role === 'assistant' ? 'Tú: ' : ''}${lastMsg.content || (lastMsg.attachment_url ? '📎 Archivo' : '')}` : 'Sin mensajes'}
          </p>
          <Marcas conv={conv} />
        </div>
        {((conv.labels && conv.labels.length > 0) || conv.client_id || conv.ai_paused || conv.needs_help || due || failed) && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {failed && (
              <span data-fallido className="rounded bg-rose-500/20 px-1 text-xs font-semibold text-rose-300">
                No enviado
              </span>
            )}
            {conv.needs_help && (
              <span data-ayuda className="rounded bg-rose-500/20 px-1 text-xs font-semibold text-rose-300">
                Pide ayuda
              </span>
            )}
            {due && (
              <span data-seguir className="rounded bg-sky-500/20 px-1 text-xs font-semibold text-sky-300">
                Seguimiento
              </span>
            )}
            {conv.client_id && (
              <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-xs font-semibold text-emerald-300">
                BD
              </span>
            )}
            {conv.ai_paused && (
              <span className="rounded bg-amber-400/20 px-1 py-0.2 text-xs font-semibold text-amber-300">
                Humano
              </span>
            )}
            {(conv.labels || []).slice(0, 2).map((lbl) => (
              <span
                key={lbl}
                className={`rounded border px-1.5 py-0.2 text-xs font-medium ${getLabelStyle(lbl)}`}
              >
                {lbl}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
