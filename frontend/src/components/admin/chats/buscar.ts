import { useEffect, useState } from 'react';
import { apiFetch } from '../../../api';

export type Hallazgo = {
  message_id: number;
  conversation_id: number;
  channel: string;
  contact_name: string;
  role: string;
  content: string;
  created_at: string;
};

/** El mensaje al que hay que saltar. `at` distingue dos saltos seguidos al mismo. */
export type Destino = { conversationId: number; messageId: number; at: number };

const PAUSE_MS = 250;

export function destino(found: Pick<Hallazgo, 'conversation_id' | 'message_id'>): Destino {
  return { conversationId: found.conversation_id, messageId: found.message_id, at: Date.now() };
}

/** Resultados de lo escrito, pidiéndolos cuando se deja de teclear. */
export function useBusqueda(text: string, conversationId?: number) {
  const [results, setResults] = useState<Hallazgo[] | null>(null);
  const [error, setError] = useState('');
  const query = text.trim();

  useEffect(() => {
    setResults(null);
    setError('');
    if (query.length < 2) return;
    let current = true;
    const params = new URLSearchParams({ q: query, ...(conversationId ? { conversation_id: String(conversationId) } : {}) });
    const timer = window.setTimeout(() => {
      apiFetch<Hallazgo[]>(`/api/admin/inbox/search?${params}`, {}, true)
        .then((found) => current && setResults(found))
        .catch((err) => current && setError(err instanceof Error ? err.message : 'No se pudo buscar.'));
    }, PAUSE_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [query, conversationId]);

  return { query, results, error };
}
