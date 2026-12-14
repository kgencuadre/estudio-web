import { useEffect, useMemo, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { Automaticos } from './chats/auto/Automaticos';
import { BarraLista } from './chats/BarraLista';
import { type ChatsTabProps, isUnread } from './chats/comun';
import { Conversacion } from './chats/Conversacion';
import { ListaConversaciones } from './chats/ListaConversaciones';
import { Simulador } from './chats/Simulador';
import { useBorrador } from './chats/useBorrador';
import { useFiltroChats } from './chats/useFiltroChats';
import { useHilo } from './chats/useHilo';
import { useMarcarLeido } from './chats/useMarcarLeido';
import { useDestino } from './chats/useDestino';

export function ChatsTab(props: ChatsTabProps) {
  const { standalone = false, fullSpace = false, conversations, connected, onLoadMoreChats, onToggleStar, counts, onOrganize } = props;
  const { selectedId, threadOpen, open: openThread, close: closeThread, keep: keepThread } = useHilo(conversations[0]?.id ?? null);
  const filter = useFiltroChats(conversations);
  const [showSimulator, setShowSimulator] = useState(false);
  const [showAuto, setShowAuto] = useState(false);
  const [simChannel, setSimChannel] = useState<'whatsapp' | 'instagram'>('whatsapp');

  // Si se pidió un chat que aún no está cargado, no se muestra (ni se marca leído) otro en su lugar.
  const activeConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) || (threadOpen ? null : filter.filteredConversations[0]) || null,
    [conversations, selectedId, threadOpen, filter.filteredConversations],
  );
  // Un borrador por conversación: nunca se envía a otra.
  const [draft, setDraft] = useBorrador(activeConv?.id ?? 0);

  useEffect(() => {
    if (activeConv) keepThread(activeConv.id);
  }, [activeConv?.id]);

  useMarcarLeido(activeConv, threadOpen, onOrganize);
  // Volver a tocar un chat marcado como no leído también lo da por leído.
  const select = (id: number) => {
    clearTarget();
    openThread(id);
    const chosen = conversations.find((c) => c.id === id);
    if (chosen && isUnread(chosen)) void onOrganize(id, { unread: false });
  };

  const { target, jump, clearTarget } = useDestino(conversations, select, onLoadMoreChats);

  const full = standalone || fullSpace;
  return (
    <div className={`flex ${full ? 'h-full w-full' : 'h-[calc(100dvh-5.75rem)] rounded-2xl border border-zinc-800 shadow-2xl'} min-h-0 flex-col overflow-hidden bg-zinc-950 md:flex-row`}>
      <aside
        className={`w-full shrink-0 flex-col border-b border-zinc-800 bg-zinc-900/80 md:flex md:w-72 md:border-r md:border-b-0 lg:w-80 ${
          threadOpen ? 'hidden' : 'flex flex-1 md:flex-none'
        }`}
      >
        <BarraLista
          standalone={standalone} connected={connected} total={filter.filteredConversations.length}
          simulatorOpen={showSimulator} onToggleSimulator={() => setShowSimulator((v) => !v)}
          autoOpen={showAuto} onToggleAuto={() => setShowAuto((v) => !v)}
        />
        {showSimulator && <Simulador {...props} simChannel={simChannel} setSimChannel={setSimChannel} onClose={() => setShowSimulator(false)} />}
        {showAuto ? <Automaticos onClose={() => setShowAuto(false)} /> : (
          <ListaConversaciones {...filter} activeId={activeConv?.id} onToggleStar={onToggleStar} onSelect={select} onPick={jump} counts={counts} onLoadMore={onLoadMoreChats} />
        )}
      </aside>

      {activeConv ? (
        <div className={`min-h-0 min-w-0 flex-1 bg-zinc-950 ${threadOpen ? 'flex' : 'hidden md:flex'}`}>
          <Conversacion
            key={activeConv.id}
            {...props}
            activeConv={activeConv}
            draft={draft}
            setDraft={setDraft}
            onBack={closeThread}
            target={target?.conversationId === activeConv.id ? target : undefined}
            onTarget={jump}
            onArrived={clearTarget}
          />
        </div>
      ) : threadOpen ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm text-zinc-300">
          <p>Este chat no está cargado.</p>
          <button type="button" onClick={closeThread} className="min-h-11 rounded-xl border border-zinc-700 px-4 font-semibold text-emerald-300 hover:bg-zinc-800">
            Volver a la lista
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-zinc-500">
          <MessageCircle className="mb-3 h-10 w-10 text-zinc-700" />
          <p className="text-sm font-medium text-zinc-300">Selecciona una conversación</p>
          <p className="mt-1 text-xs">Aquí verás los chats de WhatsApp y del sitio web en tiempo real.</p>
        </div>
      )}
    </div>
  );
}
