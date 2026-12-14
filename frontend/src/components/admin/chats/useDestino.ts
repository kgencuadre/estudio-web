import { useEffect, useState } from 'react';
import type { Conversation } from '../../../types';
import type { Destino } from './buscar';

/** A qué mensaje saltar. Si su chat no está entre los cargados, se piden más. */
export function useDestino(conversations: Conversation[], select: (id: number) => void, onLoadMore?: () => void) {
  const [target, setTarget] = useState<Destino>();
  const missing = Boolean(target && !conversations.some((c) => c.id === target.conversationId));

  useEffect(() => {
    if (missing) onLoadMore?.();
  }, [missing, conversations.length]);

  const jump = (next: Destino) => {
    select(next.conversationId); // primero: elegir un chat borra el destino anterior
    setTarget(next);
  };

  return { target, jump, clearTarget: () => setTarget(undefined) };
}
