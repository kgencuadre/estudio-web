import { useState, type ReactNode, type RefObject } from 'react';
import type { Conversation } from '../../../types';
import { Toast } from '../../../ui/Toast';
import { AccionesMensaje } from './AccionesMensaje';
import { Burbuja } from './Burbuja';
import type { Mensaje } from './mensaje';
import { useAnteriores } from './useAnteriores';
import { useSalto } from './useSalto';
import type { Destino } from './buscar';

type Props = {
  activeConv: Conversation;
  conversations: Conversation[];
  onReply: (message: Mensaje) => void;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  children?: ReactNode;
  target?: Destino;
  onArrived: () => void;
};

export function Mensajes({ activeConv, conversations, onReply, messagesEndRef, children, target, onArrived }: Props) {
  const { messages, hasMore, loading, error, loadMore, loadFrom, patch } = useAnteriores(activeConv);
  const marked = useSalto(target, messages.some((m) => m.id === target?.messageId), loadFrom, onArrived);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [notice, setNotice] = useState({ text: '', failed: false });
  return (
    <>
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
        {messages.map((m) => (
          <Burbuja key={m.id} message={m} marked={m.id === marked} quoted={messages.find((other) => other.id === m.reply_to_id)} channel={activeConv.channel} onActions={(picked) => setSelectedId(picked.id)} />
        ))}
        {children}
        <div ref={messagesEndRef} />
      </div>
      <AccionesMensaje
        message={messages.find((m) => m.id === selectedId) ?? null} conversations={conversations}
        onClose={() => setSelectedId(null)} onReply={onReply} onChanged={patch} onNotice={(text, failed = false) => setNotice({ text, failed })}
        localOnly={activeConv.channel !== 'web'}
      />
      <Toast message={notice.text} tone={notice.failed ? 'danger' : 'success'} onClose={() => setNotice({ text: '', failed: false })} />
    </>
  );
}
