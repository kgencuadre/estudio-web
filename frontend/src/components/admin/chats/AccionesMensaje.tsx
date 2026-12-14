import { useEffect, useState } from 'react';
import { Copy, Forward, Reply, Star, Trash2 } from 'lucide-react';
import { apiFetch } from '../../../api';
import type { Conversation } from '../../../types';
import { Button } from '../../../ui/Button';
import { Modal } from '../../../ui/Modal';
import { copyText, excerpt, REACTIONS, type Mensaje } from './mensaje';
import { Reenviar } from './Reenviar';

interface Props {
  message: Mensaje | null;
  conversations: Conversation[];
  onClose: () => void;
  onReply: (message: Mensaje) => void;
  onChanged: (id: number, changed: Mensaje | null) => void;
  onNotice: (text: string, failed?: boolean) => void;
  localOnly: boolean;
}

const TITLES = { menu: 'Mensaje', forward: 'Reenviar a…', delete: '¿Borrar de la bandeja?' };
const ITEM = 'w-full justify-start';

export function AccionesMensaje({ message, conversations, onClose, onReply, onChanged, onNotice, localOnly }: Props) {
  const [view, setView] = useState<keyof typeof TITLES>('menu');
  const [error, setError] = useState('');

  useEffect(() => {
    setView('menu');
    setError('');
  }, [message?.id]);

  const run = async (action: () => Promise<void>) => {
    setError('');
    try {
      await action();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la acción.');
    }
  };

  const mark = (changes: { starred?: boolean; reaction?: string; hidden?: boolean }) => run(async () => {
    const changed = await apiFetch<Mensaje>(`/api/admin/inbox/messages/${message!.id}`, { method: 'PATCH', body: JSON.stringify(changes) }, true);
    onChanged(changed.id, changes.hidden ? null : changed);
  });

  const starred = Boolean(message?.meta?.starred);
  return (
    <Modal open={message !== null} title={TITLES[view]} onClose={onClose} placement="sheet">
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
            <Button variant="quiet" className={ITEM} onClick={() => setView('delete')}><Trash2 className="h-4 w-4" aria-hidden="true" />Borrar</Button>
          </div>
        </>
      )}
      {message && view === 'forward' && (
        <Reenviar messageId={message.id} conversations={conversations} onDone={() => { onNotice('Mensaje reenviado'); onClose(); }} onFailedClosed={(text) => onNotice(text, true)} />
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
    </Modal>
  );
}
