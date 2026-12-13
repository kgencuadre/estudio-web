import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api';
import { errorText, getOverview, type PortalOverview } from './api';

const KEY = 'kg_client_portal_token';
const EXPIRED = 'Tu sesión venció. Inicia sesión nuevamente.';

/** Sesión del cliente (solo dura la pestaña) y sus datos. */
export function useOverview() {
  const [token, setToken] = useState(() => sessionStorage.getItem(KEY) || '');
  const [data, setData] = useState<PortalOverview | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const signIn = useCallback((value: string) => {
    sessionStorage.setItem(KEY, value);
    setError('');
    setToken(value);
  }, []);
  const signOut = useCallback((message = '') => {
    sessionStorage.removeItem(KEY);
    setData(null);
    setError(message);
    setToken('');
  }, []);

  useEffect(() => {
    if (!token) return;
    let live = true;
    setError('');
    getOverview(token)
      .then((value) => { if (live) setData(value); })
      .catch((failure) => {
        if (!live) return;
        // Solo una sesión rechazada saca al cliente; una falla de red se puede reintentar.
        if (failure instanceof ApiError && failure.status === 401) signOut(EXPIRED);
        else setError(errorText(failure, 'No se pudieron cargar tus datos.'));
      });
    return () => { live = false; };
  }, [token, attempt, signOut]);

  return { token, data, error, signIn, signOut, retry: () => setAttempt((value) => value + 1) };
}
