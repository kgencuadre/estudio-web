import { useEffect, useRef, useState } from 'react';
import { compressChatImage } from '../../../utils/chatImage';
import type { Conversation } from '../../../types';
import { BuscarEnChat } from './BuscarEnChat';
import type { Destino } from './buscar';
import { CabeceraChat } from './CabeceraChat';
import { Composer } from './Composer';
import { type ChatsTabProps, getDisplayName } from './comun';
import { Ficha } from './Ficha';
import { excerpt, type Mensaje } from './mensaje';
import { Mensajes } from './Mensajes';
import { PorEnviar } from './PorEnviar';
import { useEnvios } from './useEnvios';

type Props = ChatsTabProps & {
  activeConv: Conversation;
  draft: string;
  setDraft: (value: string) => void;
  onBack: () => void;
  target?: Destino;
  onTarget: (target: Destino) => void;
  onArrived: () => void;
};

export function Conversacion({ activeConv, draft, setDraft, onBack, target, onTarget, onArrived, ...actions }: Props) {
  const [searching, setSearching] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [selling, setSelling] = useState(false);
  const [quote, setQuote] = useState<Mensaje | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const envios = useEnvios(activeConv.id, async ({ convId, text, file, clientId, replyTo }) => {
    // Las fotos se achican antes de subir.
    const attachment = file?.type.startsWith('image/') ? await compressChatImage(file) : file;
    await actions.onManualReply(convId, text, clientId, attachment, replyTo);
  });

  useEffect(() => {
    if (!target) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv.id, activeConv.messages.at(-1)?.id, envios.pending.length]);

  return (
    <>
      {/* Con poco ancho la ficha ocupa el sitio de la conversación. */}
      <div className={`min-h-0 min-w-0 flex-1 flex-col ${cardOpen ? 'hidden lg:flex' : 'flex'}`}>
        <CabeceraChat
          activeConv={activeConv} onToggleStar={actions.onToggleStar} onToggleAi={actions.onToggleAi}
          onToggleArchive={actions.onToggleArchive} onDeleteConversation={actions.onDeleteConversation}
          onOrganize={actions.onOrganize} onBack={onBack} onOpenCard={() => setCardOpen(true)} onSearch={() => setSearching(true)}
          selling={selling} onSell={() => setSelling((open) => !open)}
        />
        {searching && <BuscarEnChat conversationId={activeConv.id} onPick={onTarget} onClose={() => setSearching(false)} />}
        <Mensajes target={target} onArrived={onArrived} activeConv={activeConv} conversations={actions.conversations} onReply={setQuote} messagesEndRef={messagesEndRef}>
          <PorEnviar pending={envios.pending} onRetry={envios.retry} onDiscard={envios.discard} />
        </Mensajes>
        {activeConv.blocked ? (
          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-zinc-800 p-3 text-xs text-zinc-300">
            <span>Contacto bloqueado: no le llegan tus mensajes ni entran los suyos.</span>
            <button
              type="button"
              onClick={() => void actions.onOrganize(activeConv.id, { blocked: false })}
              className="min-h-11 rounded-xl border border-zinc-700 px-4 font-semibold text-emerald-300 hover:bg-zinc-800"
            >
              Desbloquear
            </button>
          </div>
        ) : (
          <Composer activeConv={activeConv} onDraftReply={actions.onDraftReply} draft={draft} setDraft={setDraft}
            sale={selling ? {
              clientId: activeConv.client_id ?? null,
              onSaveClient: () => actions.onSaveConversationClient(activeConv.id, getDisplayName(activeConv), activeConv.phone || ''),
              onClose: () => setSelling(false),
            } : undefined}
            quote={quote ? excerpt(quote) : ''} onCancelQuote={() => setQuote(null)}
            onSend={(text, file) => { envios.send(text, file, quote?.id); setQuote(null); }}
          />
        )}
      </div>
      {cardOpen && (
        <Ficha
          activeConv={activeConv} onRenameConversation={actions.onRenameConversation}
          onSaveConversationClient={actions.onSaveConversationClient} onUpdateLabels={actions.onUpdateLabels}
          onClose={() => setCardOpen(false)}
        />
      )}
    </>
  );
}
