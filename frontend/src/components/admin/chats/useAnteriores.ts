import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../../api';
import type { Conversation } from '../../../types';

type Message = Conversation['messages'][number];

const merge = (a: Message[], b: Message[]) =>
  [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((x, y) => x.id - y.id);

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

  // Con páginas antiguas abiertas, lo que sale de los últimos se guarda para no dejar huecos.
  const seen = useRef(recent);
  useEffect(() => {
    const last = seen.current;
    seen.current = recent;
    const left = last.filter((m) => m.id < firstRecent);
    if (!left.length) return;
    setOlder((current) => {
      const kept = current[conversation.id];
      if (!kept) return current;
      // Si no queda ninguno en común puede faltar algo en medio: se vuelve a pedir desde los últimos.
      const next = left.length === last.length ? undefined : merge(kept, left);
      const { [conversation.id]: _, ...others } = current;
      return next ? { ...others, [conversation.id]: next } : others;
    });
  }, [recent]);

  const load = async (since?: number) => {
    setLoading(true);
    setError('');
    setOlder((current) => ({ ...current, [conversation.id]: current[conversation.id] ?? [] }));
    try {
      const page = await apiFetch<Message[]>(
        `/api/admin/inbox/conversations/${conversation.id}/messages?before=${messages[0].id}${since ? `&since=${since}` : ''}`, {}, true,
      );
      setOlder((current) => ({ ...current, [conversation.id]: merge(page, current[conversation.id] ?? []) }));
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
