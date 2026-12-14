import { useEffect, useMemo, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { BarraLista } from './chats/BarraLista';
import type { ChatsTabProps } from './chats/comun';
import { Conversacion } from './chats/Conversacion';
import { ListaConversaciones } from './chats/ListaConversaciones';
import { Simulador } from './chats/Simulador';
import { useFiltroChats } from './chats/useFiltroChats';
import { useHilo } from './chats/useHilo';

export function ChatsTab(props: ChatsTabProps) {
  const { standalone = false, fullSpace = false, conversations, connected, onLoadMoreChats, onToggleStar } = props;
  const { selectedId, threadOpen, open: openThread, close: closeThread, keep: keepThread } = useHilo(conversations[0]?.id ?? null);
  const filter = useFiltroChats(conversations);
  const [showSimulator, setShowSimulator] = useState(false);
  const [simChannel, setSimChannel] = useState<'whatsapp' | 'instagram'>('whatsapp');
  // Un borrador por conversación: nunca se envía a otra.
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) || filter.filteredConversations[0] || null,
    [conversations, selectedId, filter.filteredConversations],
  );
  const draftId = activeConv?.id ?? 0;

  useEffect(() => {
    if (activeConv) keepThread(activeConv.id);
  }, [activeConv?.id]);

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
        />
        {showSimulator && <Simulador {...props} simChannel={simChannel} setSimChannel={setSimChannel} onClose={() => setShowSimulator(false)} />}
        <ListaConversaciones {...filter} activeId={activeConv?.id} onToggleStar={onToggleStar} onSelect={openThread} onLoadMore={onLoadMoreChats} />
      </aside>

      {activeConv ? (
        <div className={`min-h-0 min-w-0 flex-1 bg-zinc-950 ${threadOpen ? 'flex' : 'hidden md:flex'}`}>
          <Conversacion
            key={activeConv.id}
            {...props}
            activeConv={activeConv}
            draft={drafts[draftId] ?? ''}
            setDraft={(value) => setDrafts((current) => ({ ...current, [draftId]: value }))}
            onBack={closeThread}
          />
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
