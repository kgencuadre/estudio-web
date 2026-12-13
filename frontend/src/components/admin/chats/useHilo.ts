import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

const CELULAR = '(max-width: 767px)';

/** Conversación abierta. En el celular es una pantalla aparte: atrás vuelve a la lista. */
export function useHilo(firstId: number | null) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const fromUrl = Number(params.get('conversation')) || null;
  const [chosen, setChosen] = useState<number | null>(fromUrl);

  const withConversation = (id: number | null) => {
    const next = new URLSearchParams(params);
    next.set('tab', 'chats');
    if (id === null) next.delete('conversation');
    else next.set('conversation', String(id));
    return next;
  };

  const open = (id: number) => {
    setChosen(id);
    const phone = window.matchMedia(CELULAR).matches;
    setParams(withConversation(id), phone && !fromUrl ? { state: { hilo: true } } : { replace: true, state: location.state });
  };

  const close = () => {
    if (location.state?.hilo) navigate(-1);
    else setParams(withConversation(null), { replace: true });
  };

  // Fija la conversación que se está viendo: la lista se reordena sola cuando llegan mensajes.
  return { selectedId: fromUrl ?? chosen ?? firstId, threadOpen: fromUrl !== null, open, close, keep: setChosen };
}
