import { useEffect, useRef, useState } from 'react';
import { compressChatImage } from '../../../utils/chatImage';
import type { Conversation } from '../../../types';
import { CabeceraChat } from './CabeceraChat';
import { Composer } from './Composer';
import type { ChatsTabProps } from './comun';
import { Ficha } from './Ficha';
import { Mensajes } from './Mensajes';
import { PorEnviar } from './PorEnviar';
import { useEnvios } from './useEnvios';

type Props = ChatsTabProps & {
  activeConv: Conversation;
  draft: string;
  setDraft: (value: string) => void;
  onBack: () => void;
};

export function Conversacion({ activeConv, draft, setDraft, onBack, ...actions }: Props) {
  const [cardOpen, setCardOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const envios = useEnvios(activeConv.id, async ({ convId, text, file, clientId }) => {
    // Las fotos se achican antes de subir.
    const attachment = file?.type.startsWith('image/') ? await compressChatImage(file) : file;
    await actions.onManualReply(convId, text, clientId, attachment);
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv.id, activeConv.messages.at(-1)?.id, envios.pending.length]);

  return (
    <>
      {/* Con poco ancho la ficha ocupa el sitio de la conversación. */}
      <div className={`min-h-0 min-w-0 flex-1 flex-col ${cardOpen ? 'hidden lg:flex' : 'flex'}`}>
        <CabeceraChat
          activeConv={activeConv} onToggleStar={actions.onToggleStar} onToggleAi={actions.onToggleAi}
          onToggleArchive={actions.onToggleArchive} onDeleteConversation={actions.onDeleteConversation}
          onBack={onBack} onOpenCard={() => setCardOpen(true)}
        />
        <Mensajes activeConv={activeConv} messagesEndRef={messagesEndRef}>
          <PorEnviar pending={envios.pending} onRetry={envios.retry} onDiscard={envios.discard} />
        </Mensajes>
        <Composer activeConv={activeConv} onDraftReply={actions.onDraftReply} draft={draft} setDraft={setDraft} onSend={envios.send} />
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
