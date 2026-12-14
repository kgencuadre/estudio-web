import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { apiFetch } from '../../../api';
import { compressChatImage } from '../../../utils/chatImage';
import type { Conversation } from '../../../types';
import { CabeceraChat } from './CabeceraChat';
import type { ChatsTabProps } from './comun';
import { Ficha } from './Ficha';
import { Mensajes } from './Mensajes';
import { Redactor } from './Redactor';

type Props = ChatsTabProps & {
  activeConv: Conversation;
  draft: string;
  setDraft: (value: string) => void;
  onBack: () => void;
};

export function Conversacion({ activeConv, draft, setDraft, onBack, ...actions }: Props) {
  const [sending, setSending] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv.id, activeConv.messages.at(-1)?.id]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await actions.onManualReply(activeConv.id, text);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const sendImage = async (file?: File) => {
    if (!file || activeConv.channel !== 'web') return;
    setImageBusy(true);
    try {
      const form = new FormData();
      form.append('image', await compressChatImage(file));
      await apiFetch(`/api/admin/conversations/${activeConv.id}/reply-image`, { method: 'POST', body: form }, true);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'No se pudo enviar la imagen.');
    } finally {
      setImageBusy(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  return (
    <>
      {/* Con poco ancho la ficha ocupa el sitio de la conversación. */}
      <div className={`min-h-0 min-w-0 flex-1 flex-col ${cardOpen ? 'hidden lg:flex' : 'flex'}`}>
        <CabeceraChat
          activeConv={activeConv} onToggleStar={actions.onToggleStar} onToggleAi={actions.onToggleAi}
          onToggleArchive={actions.onToggleArchive} onDeleteConversation={actions.onDeleteConversation}
          onBack={onBack} onOpenCard={() => setCardOpen(true)}
        />
        <Mensajes activeConv={activeConv} messagesEndRef={messagesEndRef} />
        <Redactor
          activeConv={activeConv} onDraftReply={actions.onDraftReply} draft={draft} setDraft={setDraft}
          sending={sending} drafting={drafting} setDrafting={setDrafting} imageBusy={imageBusy}
          imageInputRef={imageInputRef} sendImage={sendImage} handleSend={handleSend}
        />
        {imageBusy && <p className="bg-zinc-900 px-3 py-1 text-center text-xs text-zinc-400">Comprimiendo y enviando imagen…</p>}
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
