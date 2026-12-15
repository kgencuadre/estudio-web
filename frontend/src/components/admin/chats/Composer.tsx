import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type React from 'react';
import { Mic, Paperclip, Pause, Play, Send, Smile, Sparkles, Trash2, X } from 'lucide-react';
import type { Conversation } from '../../../types';
import type { ChatsTabProps } from './comun';
import { Emojis } from './Emojis';
import { PlantillasSheet } from './PlantillasSheet';
import { useGrabadora } from './useGrabadora';
import { Vender, type Venta } from './sell/Vender';
import { matches, Rapidas } from './quick/Rapidas';
import { photoFile, type Rapida, useRapidas } from './quick/useRapidas';

type Props = Pick<ChatsTabProps, 'onDraftReply'> & {
  activeConv: Conversation;
  draft: string;
  setDraft: (value: string) => void;
  onSend: (text: string, file?: File) => void;
  quote: string;
  onCancelQuote: () => void;
  sale?: Omit<Venta, 'onInsert'>;
};

const ACCEPTED = 'image/jpeg,image/png,image/webp,audio/*,application/pdf';
const MAX_HEIGHT = 128;
const ROUND = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50';
const SEND_COLOR = { whatsapp: 'bg-emerald-500 hover:bg-emerald-400', instagram: 'bg-pink-500 hover:bg-pink-400', web: 'bg-amber-400 hover:bg-amber-300' };

export function Composer({ activeConv, onDraftReply, draft, setDraft, onSend, quote, onCancelQuote, sale }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [emojisOpen, setEmojisOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const mic = useGrabadora();
  const [editing, setEditing] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [fetching, setFetching] = useState(false);
  const [suggestNotice, setSuggestNotice] = useState('');
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  // Un «/» solo, sin espacios, es un atajo; el editor se queda abierto aunque cambie la caja.
  const shortcut = /^\/\S*$/.test(draft) && !file;
  const quick = useRapidas(activeConv.id, shortcut);
  const sendColor = `${ROUND} text-zinc-950 ${SEND_COLOR[activeConv.channel]}`;

  // La caja crece con lo escrito hasta unas cinco líneas.
  useLayoutEffect(() => {
    const box = textRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, MAX_HEIGHT)}px`;
  }, [draft, mic.recording]);

  useEffect(() => {
    if (quote) textRef.current?.focus();
  }, [quote]);

  const pick = async (reply: Rapida) => {
    setPhotoError('');
    setDraft(reply.filled);
    textRef.current?.focus();
    if (!reply.photo_url) return;
    setFetching(true);
    try {
      setFile(await photoFile(reply));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'No se pudo traer la foto.');
    } finally {
      setFetching(false);
    }
  };

  const insertSale = (text: string, attachment?: File) => {
    setDraft(text);
    if (attachment) setFile(attachment);
    sale?.onClose();
    textRef.current?.focus();
  };

  const submit = () => {
    if (fetching || (!draft.trim() && !file)) return;
    onSend(draft.trim(), file ?? undefined);
    setDraft('');
    setFile(null);
    setEmojisOpen(false);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const first = shortcut ? matches(quick.replies, draft)[0] : undefined;
    if (first && (event.key === 'Tab' || event.key === 'Enter') && !event.shiftKey) {
      event.preventDefault();
      void pick(first);
      return;
    }
    // En el celular Enter baja de línea, como en WhatsApp.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || !window.matchMedia('(pointer: fine)').matches) return;
    event.preventDefault();
    submit();
  };

  const onPaste = (event: React.ClipboardEvent) => {
    const pasted = Array.from(event.clipboardData.files)[0];
    if (!pasted) return;
    event.preventDefault();
    setFile(pasted);
  };

  const insert = (emoji: string) => {
    const at = textRef.current?.selectionStart ?? draft.length;
    setDraft(draft.slice(0, at) + emoji + draft.slice(textRef.current?.selectionEnd ?? at));
  };

  const suggest = async () => {
    setDrafting(true);
    setSuggestNotice('');
    const before = latestDraft.current;
    try {
      const suggestion = await onDraftReply(activeConv.id);
      if (!suggestion) setSuggestNotice('No hubo ninguna sugerencia.');
      else if (latestDraft.current !== before) setSuggestNotice('No se cambió lo que escribiste mientras llegaba la sugerencia.');
      else setDraft(suggestion);
    } catch (err) {
      setSuggestNotice(err instanceof Error ? err.message : 'No se pudo sugerir una respuesta.');
    } finally {
      setDrafting(false);
    }
  };

  const sendRecording = async () => {
    const note = await mic.stop();
    if (note) onSend('', note);
  };

  const secLeft = activeConv.window_seconds_left;
  const showWindowBar = activeConv.channel === 'whatsapp' && secLeft !== null && secLeft !== undefined;
  const windowLabel = activeConv.window_open === false
    ? 'Ventana de 24 h cerrada · Solo plantillas aprobadas'
    : secLeft ? `Ventana 24 h: quedan ${Math.floor(secLeft / 3600)} h ${Math.floor((secLeft % 3600) / 60)} min` : '';

  return (
    <div data-redactor className="shrink-0 border-t border-zinc-800 bg-zinc-900/95 pb-[env(safe-area-inset-bottom)]">
      {showWindowBar && (
        <div className={`flex items-center justify-between gap-2 px-3 py-1.5 text-xs ${activeConv.window_open === false ? 'bg-amber-950/60 text-amber-200' : 'bg-zinc-950/60 text-zinc-400'}`}>
          <span className="truncate">{windowLabel}</span>
          <button type="button" onClick={() => setTemplatesOpen((v) => !v)} className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg px-2.5 text-xs font-medium text-emerald-400 hover:bg-zinc-800">
            Plantillas
          </button>
        </div>
      )}
      {templatesOpen && <PlantillasSheet convId={activeConv.id} onClose={() => setTemplatesOpen(false)} onSent={() => setTemplatesOpen(false)} />}
      {sale && <Vender {...sale} onInsert={insertSale} />}
      {emojisOpen && <Emojis onPick={insert} />}
      {(shortcut || editing) && <Rapidas {...quick} typed={draft} onPick={(reply) => void pick(reply)} onEditing={setEditing} />}
      {photoError && <p role="alert" className="px-3 pt-2 text-xs text-red-400">{photoError}</p>}
      {fetching && <p role="status" className="px-3 pt-2 text-xs text-zinc-300">Trayendo la foto…</p>}
      {suggestNotice && <p role="alert" className="px-3 pt-2 text-xs text-amber-300">{suggestNotice}</p>}
      {mic.error && <p role="alert" className="px-3 pt-2 text-xs text-red-400">{mic.error}</p>}
      {quote && (
        <div className="flex items-center gap-2 px-3 pt-2 text-xs text-zinc-200">
          <p className="line-clamp-2 min-w-0 flex-1 rounded-md border-l-4 border-emerald-500 bg-zinc-950 px-2 py-1 break-words">{quote}</p>
          <button type="button" onClick={onCancelQuote} aria-label="Cancelar respuesta" title="Cancelar respuesta" className={`${ROUND} border border-zinc-700`}><X className="h-4 w-4" /></button>
        </div>
      )}
      {quote && activeConv.channel !== 'web' && <p className="px-3 pt-1 text-xs text-zinc-400">La otra persona no verá a qué mensaje respondes.</p>}
      {file && (
        <div className="flex items-center gap-2 px-3 pt-2 text-xs text-zinc-200">
          <p className="min-w-0 flex-1 truncate">📎 {file.name}</p>
          <button type="button" onClick={() => setFile(null)} aria-label="Quitar adjunto" title="Quitar adjunto" className={`${ROUND} border border-zinc-700`}><X className="h-4 w-4" /></button>
        </div>
      )}
      {mic.recording ? (
        <div className="flex items-center gap-2 px-2 py-2 sm:px-3.5">
          <button type="button" onClick={mic.cancel} aria-label="Cancelar grabación" title="Borrar y empezar de nuevo" className={`${ROUND} border border-zinc-700 text-zinc-300`}><Trash2 className="h-4 w-4" /></button>
          <p role="status" className="min-w-0 flex-1 text-center text-sm text-red-400">{mic.cut ? 'Grabación detenida' : mic.paused ? 'En pausa' : '● Grabando'} {Math.floor(mic.seconds / 60)}:{String(mic.seconds % 60).padStart(2, '0')}</p>
          {!mic.cut && (
            <button type="button" onClick={mic.togglePause} aria-label={mic.paused ? 'Reanudar grabación' : 'Pausar grabación'} title={mic.paused ? 'Reanudar grabación' : 'Pausar grabación'} className={`${ROUND} border border-zinc-700 text-zinc-300`}>
              {mic.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
          <button type="button" onClick={() => void sendRecording()} aria-label="Enviar audio" title="Enviar audio" className={sendColor}><Send className="h-4 w-4" /></button>
        </div>
      ) : (
        <div className="flex items-end gap-1.5 px-2 py-2 sm:gap-2 sm:px-3.5">
          <button type="button" disabled={drafting} onClick={() => void suggest()} aria-label="Sugerir respuesta con IA" title="Sugerir respuesta con IA (estilo humano)" className={`${ROUND} border border-amber-400/30 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20`}>
            <Sparkles className="h-4 w-4" />
          </button>
          <div className="flex min-w-0 flex-1 items-end rounded-3xl border border-zinc-700 bg-zinc-950 focus-within:border-emerald-500">
            <button type="button" onClick={() => setEmojisOpen((open) => !open)} aria-label="Emojis" title="Emojis" aria-expanded={emojisOpen} className={`${ROUND} text-zinc-400`}><Smile className="h-5 w-5" /></button>
            <textarea
              ref={textRef} rows={1} value={draft} aria-label="Mensaje" placeholder="Mensaje"
              onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown} onPaste={onPaste}
              className="block min-h-[42px] min-w-0 flex-1 resize-none bg-transparent py-2.5 pr-3 text-base leading-5 text-white placeholder:text-zinc-500 focus:outline-none sm:text-sm"
            />
          </div>
          <input ref={fileRef} type="file" accept={ACCEPTED} className="hidden" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          <button type="button" onClick={() => fileRef.current?.click()} aria-label="Adjuntar" title="Adjuntar foto, audio o PDF" className={`${ROUND} border border-zinc-700 text-zinc-300 hover:bg-zinc-800`}><Paperclip className="h-4 w-4" /></button>
          {draft.trim() || file ? (
            <button type="button" disabled={fetching} onClick={submit} aria-label="Enviar mensaje" title="Enviar mensaje" className={sendColor}><Send className="h-4 w-4" /></button>
          ) : (
            <button type="button" onClick={() => void mic.start()} aria-label="Grabar audio" title="Grabar audio" className={sendColor}><Mic className="h-4 w-4" /></button>
          )}
        </div>
      )}
    </div>
  );
}
