import { useState } from 'react';
import { apiFetch } from '../../../api';
import type { Conversation } from '../../../types';

type Message = Conversation['messages'][number];

/** Mensajes anteriores a los que trae la lista, pedidos de a una página por chat. */
export function useAnteriores(conversation: Conversation) {
  const [older, setOlder] = useState<Record<number, Message[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const recent = conversation.messages;
  const firstRecent = recent[0]?.id ?? 0;
  const previous = (older[conversation.id] ?? []).filter((m) => m.id < firstRecent);
  const messages = [...previous, ...recent];
  const hasMore = messages.length < (conversation.message_count ?? messages.length);

  const load = async (since?: number) => {
    setLoading(true);
    setError('');
    try {
      const page = await apiFetch<Message[]>(
        `/api/admin/inbox/conversations/${conversation.id}/messages?before=${messages[0].id}${since ? `&since=${since}` : ''}`, {}, true,
      );
      setOlder((current) => ({ ...current, [conversation.id]: [...page, ...previous] }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los mensajes anteriores.');
    } finally {
      setLoading(false);
    }
  };

  // La lista se actualiza sola; las páginas ya cargadas hay que corregirlas aquí (null = quitado).
  const patch = (id: number, changed: Message | null) => {
    setOlder((current) => ({
      ...current,
      [conversation.id]: (current[conversation.id] ?? []).flatMap((m) => (m.id !== id ? [m] : changed ? [changed] : [])),
    }));
  };

  const loadMore = () => load();
  const loadFrom = (messageId: number) => load(messageId);

  return { messages, hasMore, loading, error, loadMore, loadFrom, patch };
}
