import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../../api';

const ASK_MS = 1000;
const RETRY_MS = 5000;

/** Pregunta cada segundo si hay algo nuevo y solo entonces refresca. Reconecta solo. */
export function useEnVivo(active: boolean, onChange: () => Promise<void>) {
  const [connected, setConnected] = useState(true);
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timer = 0;
    let since = '';

    const ask = async () => {
      let delay = ASK_MS;
      if (document.visibilityState === 'visible') {
        try {
          const { cursor } = await apiFetch<{ cursor: string }>('/api/admin/inbox/changes', {}, true);
          if (cursor !== since && !cancelled) await latest.current();
          since = cursor;
          if (!cancelled) setConnected(true);
        } catch (err) {
          console.warn('Bandeja sin conexión; se reintenta.', err);
          if (!cancelled) setConnected(false);
          delay = RETRY_MS;
        }
      }
      if (!cancelled) timer = window.setTimeout(ask, delay);
    };

    void ask();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [active]);

  return connected;
}
