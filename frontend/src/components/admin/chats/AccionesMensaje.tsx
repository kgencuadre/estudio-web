import { useEffect, useRef, useState } from 'react';
import { Copy, Forward, Info, Languages, Pin, Reply, Star, Trash2 } from 'lucide-react';
import { apiFetch } from '../../../api';
import type { Conversation } from '../../../types';
import { Button } from '../../../ui/Button';
import { Modal } from '../../../ui/Modal';
import { copyText, excerpt, REACTIONS, type Mensaje } from './mensaje';
import { Reenviar } from './Reenviar';
import { canTranslate, translateToSpanish } from './traducir';
import { InfoMensaje } from './InfoMensaje';

interface Props {
  message: Mensaje | null;
  conversations: Conversation[];
  onClose: () => void;
  onReply: (message: Mensaje) => void;
  onChanged: (id: number, changed: Mensaje | null) => void;
  onNotice: (text: string, failed?: boolean) => void;
  localOnly: boolean;
}

const TITLES = { menu: 'Mensaje', forward: 'Reenviar a…', delete: '¿Borrar de la bandeja?', info: 'Info del mensaje', translate: 'Traducción' };
const ITEM = 'w-full justify-start';

export function AccionesMensaje({ message, conversations, onClose, onReply, onChanged, onNotice, localOnly }: Props) {
  const [view, setView] = useState<keyof typeof TITLES>('menu');
  const [error, setError] = useState('');
  const [translation, setTranslation] = useState('');
  const current = useRef<number | undefined>(undefined);
  const body = useRef<HTMLDivElement>(null);
  current.current = message?.id;

  useEffect(() => {
    setView('menu');
    setError('');
    setTranslation('');
  }, [message?.id]);

  // Al cambiar de vista el botón que tenía el foco desaparece: el foco pasa al contenido.
  useEffect(() => { body.current?.focus(); }, [view]);

  const run = async (action: () => Promise<void>) => {
    setError('');
    try {
      await action();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la acción.');
    }
  };

  const mark = (changes: { starred?: boolean; pinned?: boolean; reaction?: string; hidden?: boolean }) => run(async () => {
    const changed = await apiFetch<Mensaje>(`/api/admin/inbox/messages/${message!.id}`, { method: 'PATCH', body: JSON.stringify(changes) }, true);
    onChanged(changed.id, changes.hidden ? null : changed);
  });

  const translate = async (target: Mensaje) => {
    setError('');
    setTranslation('');
    setView('translate');
    try {
      const result = await translateToSpanish(target.content);
      if (current.current === target.id) setTranslation(result);
    } catch (err) {
      if (current.current === target.id) setError(err instanceof Error ? err.message : 'No se pudo traducir.');
    }
  };

  const starred = Boolean(message?.meta?.starred);
  const pinned = Boolean(message?.meta?.pinned);
  return (
    <Modal open={message !== null} title={TITLES[view]} onClose={onClose} placement="sheet">
      <div ref={body} tabIndex={-1} className="flex flex-col gap-4 outline-none">
      {message && view === 'menu' && (
        <>
          <div className="flex flex-wrap justify-between gap-1">
            {REACTIONS.map((emoji) => (
              <button
                key={emoji} type="button" aria-label={`Reaccionar con ${emoji}`} aria-pressed={message.meta?.reaction === emoji}
                onClick={() => void mark({ reaction: message.meta?.reaction === emoji ? '' : emoji })}
                className="h-11 w-11 rounded-full text-xl hover:bg-ui-surface-2 aria-pressed:bg-ui-surface-2"
              >
                {emoji}
              </button>
            ))}
          </div>
          {localOnly && <p className="text-xs text-ui-muted">Las reacciones solo se ven en esta bandeja, y la otra persona no verá a qué mensaje respondes.</p>}
          <div className="flex flex-col gap-1">
            <Button variant="quiet" className={ITEM} onClick={() => { onReply(message); onClose(); }}><Reply className="h-4 w-4" aria-hidden="true" />Responder</Button>
            <Button variant="quiet" className={ITEM} onClick={() => setView('forward')}><Forward className="h-4 w-4" aria-hidden="true" />Reenviar</Button>
            {message.content && (
              <Button variant="quiet" className={ITEM} onClick={() => void run(async () => { await copyText(message.content); onNotice('Mensaje copiado'); })}>
                <Copy className="h-4 w-4" aria-hidden="true" />Copiar
              </Button>
            )}
            <Button variant="quiet" className={ITEM} onClick={() => void mark({ starred: !starred })}><Star className="h-4 w-4" aria-hidden="true" />{starred ? 'Quitar destacado' : 'Destacar'}</Button>
            <Button variant="quiet" className={ITEM} onClick={() => void mark({ pinned: !pinned })}><Pin className="h-4 w-4" aria-hidden="true" />{pinned ? 'Desfijar mensaje' : 'Fijar mensaje'}</Button>
            {message.content && canTranslate() && (
              <Button variant="quiet" className={ITEM} onClick={() => void translate(message)}><Languages className="h-4 w-4" aria-hidden="true" />Traducir al español</Button>
            )}
            <Button variant="quiet" className={ITEM} onClick={() => setView('info')}><Info className="h-4 w-4" aria-hidden="true" />Info</Button>
            <Button variant="quiet" className={ITEM} onClick={() => setView('delete')}><Trash2 className="h-4 w-4" aria-hidden="true" />Borrar</Button>
          </div>
        </>
      )}
      {message && view === 'forward' && (
        <Reenviar messageId={message.id} conversations={conversations} onDone={() => { onNotice('Mensaje reenviado'); onClose(); }} onFailedClosed={(text) => onNotice(text, true)} />
      )}
      {message && view === 'info' && <InfoMensaje message={message} />}
      {message && view === 'translate' && (
        <p data-traduccion role="status" className="rounded-ui-sm bg-ui-surface-2 px-3 py-2 text-sm break-words whitespace-pre-wrap">{translation || (error ? '' : 'Traduciendo…')}</p>
      )}
      {message && view === 'delete' && (
        <>
          <p className="line-clamp-3 rounded-ui-sm bg-ui-surface-2 px-3 py-2 text-sm break-words">{excerpt(message)}</p>
          <p className="text-base text-ui-muted">Desaparece solo de esta bandeja. La otra persona lo seguirá viendo.</p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button variant="danger" onClick={() => void mark({ hidden: true })}>Borrar de la bandeja</Button>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
      </div>
    </Modal>
  );
}
