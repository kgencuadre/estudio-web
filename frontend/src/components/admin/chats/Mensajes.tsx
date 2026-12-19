import { Fragment, useState, type ReactNode, type RefObject } from 'react';
import type { Conversation } from '../../../types';
import { Toast } from '../../../ui/Toast';
import { AccionesMensaje } from './AccionesMensaje';
import { Archivos } from './Archivos';
import { BarraHilo } from './BarraHilo';
import { Burbuja } from './Burbuja';
import { firstUnreadMessage, type Mensaje } from './mensaje';
import { useAnteriores } from './useAnteriores';
import { useSalto } from './useSalto';
import { destino, type Destino } from './buscar';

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
  const [own, setOwn] = useState<Destino>();
  // El primer mensaje sin leer al abrir el chat: abrirlo ya lo da por leído, pero el separador debe seguir ahí.
  const unreadNow = activeConv.unread ?? 0;
  const [opened, setOpened] = useState({ id: activeConv.id, firstId: firstUnreadMessage(messages, unreadNow) });
  if (opened.id !== activeConv.id) {
    setOpened({ id: activeConv.id, firstId: firstUnreadMessage(messages, unreadNow) });
    setOwn(undefined);
  } else if (opened.firstId === null && unreadNow > 0) {
    setOpened({ id: activeConv.id, firstId: firstUnreadMessage(messages, unreadNow) });
  }
  const unreadCount = opened.firstId === null ? 0 : messages.filter((m) => m.role === 'user' && m.id >= opened.firstId!).length;
  const goal = own ?? target;
  const marked = useSalto(goal, messages.some((m) => m.id === goal?.messageId), loadFrom, () => { setOwn(undefined); onArrived(); });
  const [filesOpen, setFilesOpen] = useState(false);
  const pinned = [...messages].reverse().find((m) => m.meta?.pinned);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [notice, setNotice] = useState({ text: '', failed: false });
  return (
    <>
      <BarraHilo
        pinned={pinned} onOpenFiles={() => setFilesOpen(true)}
        onGoPinned={(found) => setOwn(destino({ message_id: found.id, conversation_id: activeConv.id }))}
      />
      <Archivos open={filesOpen} messages={messages} onClose={() => setFilesOpen(false)} />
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
          <Fragment key={m.id}>
            {m.id === opened.firstId && (
              <p data-no-leidos role="separator" aria-label="Mensajes no leídos" className="my-2 rounded-lg bg-zinc-800/80 px-3 py-1 text-center text-xs font-semibold text-emerald-300">
                {unreadCount === 1 ? '1 mensaje no leído' : `${unreadCount} mensajes no leídos`}
              </p>
            )}
            <Burbuja message={m} marked={m.id === marked} quoted={messages.find((other) => other.id === m.reply_to_id)} channel={activeConv.channel} onActions={(picked) => setSelectedId(picked.id)} />
          </Fragment>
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
