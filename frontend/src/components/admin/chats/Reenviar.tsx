import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../../api';
import type { Conversation } from '../../../types';
import { Button } from '../../../ui/Button';
import { getDisplayName } from './comun';

const CHANNELS = { web: 'Web', whatsapp: 'WhatsApp', instagram: 'Instagram' };

interface Props { messageId: number; conversations: Conversation[]; onDone: () => void; onFailedClosed: (text: string) => void }

export function Reenviar({ messageId, conversations, onDone, onFailedClosed }: Props) {
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  // El mismo identificador al reintentar: un envío que sí llegó no se repite.
  const attempt = useRef(`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

  const forward = async (conversationId: number) => {
    setSending(true);
    setError('');
    try {
      await apiFetch(`/api/admin/inbox/messages/${messageId}/forward`, {
        method: 'POST', body: JSON.stringify({ conversation_id: conversationId, client_id: attempt.current }),
      }, true);
      onDone();
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Inténtalo de nuevo.';
      if (!open.current) return onFailedClosed(`No se reenvió el mensaje. ${reason}`);
      setError(reason);
      setSending(false);
    }
  };

  return (
    <>
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
      <ul className="max-h-[50dvh] overflow-y-auto">
        {conversations.map((conversation) => (
          <li key={conversation.id}>
            <Button variant="quiet" className="w-full justify-between" disabled={sending} onClick={() => void forward(conversation.id)}>
              <span className="min-w-0 truncate">{getDisplayName(conversation)}</span>
              <span className="shrink-0 text-xs font-normal">{CHANNELS[conversation.channel]}</span>
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
