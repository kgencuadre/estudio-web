import type React from 'react';
import { ImagePlus, Send, Sparkles } from 'lucide-react';
import type { Conversation } from '../../../types';
import type { ChatsTabProps } from './comun';

type Props = Pick<ChatsTabProps, 'onDraftReply'> & {
  activeConv: Conversation;
  draft: string;
  setDraft: (value: string) => void;
  sending: boolean;
  drafting: boolean;
  setDrafting: (value: boolean) => void;
  imageBusy: boolean;
  imageInputRef: React.RefObject<HTMLInputElement | null>;
  sendImage: (file?: File) => Promise<void>;
  handleSend: (e: React.FormEvent) => Promise<void>;
};

export function Redactor({ activeConv, onDraftReply, draft, setDraft, sending, drafting, setDrafting, imageBusy, imageInputRef, sendImage, handleSend }: Props) {
  return (
    <form
      onSubmit={handleSend}
      className="flex shrink-0 items-center gap-1.5 border-t border-zinc-800 bg-zinc-900/95 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:gap-2 sm:px-3.5 sm:py-2.5"
    >
      {activeConv.channel === 'web' && <>
        <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => void sendImage(e.target.files?.[0])} />
        <button type="button" disabled={imageBusy} onClick={() => imageInputRef.current?.click()} title="Adjuntar imagen" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"><ImagePlus className="h-4 w-4" /></button>
      </>}
      <button
        type="button"
        disabled={drafting}
        onClick={async () => {
          setDrafting(true);
          try {
            const suggestion = await onDraftReply(activeConv.id);
            if (suggestion) setDraft(suggestion);
          } finally {
            setDrafting(false);
          }
        }}
        title="Sugerir respuesta con IA (estilo humano)"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 p-0 text-[11px] font-semibold text-amber-300 transition hover:bg-amber-400/20 disabled:opacity-50 sm:w-auto sm:px-3"
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{drafting ? 'Pensando...' : 'Sugerir IA'}</span>
      </button>
      <input
        type="text"
        enterKeyHint="send"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={
          activeConv.channel === 'whatsapp'
            ? 'Escribe un mensaje para enviar por WhatsApp...'
            : activeConv.channel === 'instagram'
            ? 'Escribe un mensaje para enviar por Instagram DM...'
            : 'Escribe una respuesta manual en el chat...'
        }
        className="h-11 min-w-0 flex-1 rounded-full border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none sm:px-4 sm:text-sm"
      />
      <button
        type="submit"
        disabled={sending || !draft.trim()}
        aria-label={sending ? 'Enviando mensaje' : 'Enviar mensaje'}
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${
          activeConv.channel === 'whatsapp'
            ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
            : activeConv.channel === 'instagram'
            ? 'bg-pink-500 text-zinc-950 hover:bg-pink-400'
            : 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
        }`}
        title="Enviar mensaje"
      >
        <Send className="h-4 w-4" />
      </button>
    </form>
  );
}
