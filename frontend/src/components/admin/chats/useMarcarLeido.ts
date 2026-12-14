import { useEffect, useState } from 'react';
import type { Conversation } from '../../../types';
import type { ChatChanges } from './organizar';

/** Lo que llega a un chat abierto y a la vista queda leído. */
export function useMarcarLeido(conv: Conversation | null, open: boolean, onOrganize: (id: number, changes: ChatChanges) => Promise<void>) {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  const lastId = conv?.messages.at(-1)?.id;
  useEffect(() => {
    if (open && visible && conv && lastId && conv.unread) void onOrganize(conv.id, { read_up_to: lastId });
  }, [conv?.id, lastId, open, visible]);
}
