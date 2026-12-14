import { CheckCheck, ChevronDown, Forward, Star } from 'lucide-react';
import type { Conversation } from '../../../types';
import { Adjunto } from '../../chat/Adjunto';
import { formatTime } from './comun';
import { excerpt, type Mensaje } from './mensaje';

const SENT = {
  whatsapp: { bubble: 'rounded-tr-sm bg-emerald-700/85 text-white', foot: 'text-emerald-200/80' },
  instagram: { bubble: 'rounded-tr-sm bg-pink-600/85 text-white', foot: 'text-pink-100/80' },
  web: { bubble: 'rounded-tr-sm bg-amber-500/90 text-zinc-950', foot: 'text-zinc-900/75' },
};
const RECEIVED = { bubble: 'rounded-tl-sm bg-zinc-800 text-zinc-100', foot: 'text-zinc-400' };

interface Props { message: Mensaje; quoted?: Mensaje; marked?: boolean; channel: Conversation['channel']; onActions: (message: Mensaje) => void }

export function Burbuja({ message, quoted, marked = false, channel, onActions }: Props) {
  const isUser = message.role === 'user';
  const tone = isUser ? RECEIVED : SENT[channel];
  const reaction = message.meta?.reaction;
  return (
    <div
      data-mensaje data-id={message.id} data-marcado={marked || undefined}
      className={`flex items-center gap-1 rounded-xl transition-colors ${marked ? 'bg-emerald-400/20' : ''} ${isUser ? 'justify-start' : 'flex-row-reverse'}`}
    >
      <div className={`flex max-w-[82%] min-w-0 flex-col ${isUser ? 'items-start' : 'items-end'}`}>
        <div className={`max-w-full rounded-2xl px-3.5 py-2 text-xs shadow-sm sm:text-sm ${tone.bubble}`}>
          {Boolean(message.meta?.forwarded) && <p className={`mb-1 flex items-center gap-1 text-xs italic ${tone.foot}`}><Forward className="h-3 w-3" />Reenviado</p>}
          {message.reply_to_id != null && (
            <p data-cita className="mb-1 line-clamp-2 rounded-md border-l-4 border-current bg-black/15 px-2 py-1 text-xs break-words">{excerpt(quoted)}</p>
          )}
          {message.attachment_url && <Adjunto url={message.attachment_url} type={message.attachment_type} name={message.meta?.name as string | undefined} imageClass="mb-1 max-h-64 rounded-xl object-contain" />}
          <p className="whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>
          <div className={`mt-1 flex items-center justify-end gap-1 text-xs ${tone.foot}`}>
            {Boolean(message.meta?.starred) && <Star role="img" aria-label="Destacado" className="h-3 w-3 fill-current" />}
            {!isUser && (message.author || message.sender === 'ia') && <span className="font-semibold">{message.author || 'IA'} ·</span>}
            <span>{formatTime(message.created_at)}</span>
            {!isUser && <CheckCheck className="h-3 w-3" />}
          </div>
        </div>
        {typeof reaction === 'string' && <span data-reaccion className="-mt-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-sm">{reaction}</span>}
      </div>
      <button type="button" onClick={() => onActions(message)} aria-label="Acciones del mensaje" title="Acciones del mensaje" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200">
        <ChevronDown className="h-4 w-4" />
      </button>
    </div>
  );
}
