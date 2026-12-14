import { useEffect, useState } from 'react';
import type { Destino } from './buscar';

const HIGHLIGHT_MS = 2500;

/** Trae lo necesario, lleva el hilo hasta el mensaje buscado y lo señala un momento. */
export function useSalto(target: Destino | undefined, loaded: boolean, loadFrom: (messageId: number) => Promise<void>, onArrived: () => void) {
  const [marked, setMarked] = useState<number | null>(null);
  const [missed, setMissed] = useState<number | null>(null);

  useEffect(() => {
    if (!target) return;
    if (!loaded) {
      void loadFrom(target.messageId).then(() => setMissed(target.at));
      return;
    }
    document.querySelector(`[data-hilo] [data-id="${target.messageId}"]`)?.scrollIntoView({ block: 'center' });
    setMarked(target.messageId);
  }, [target?.at, loaded]);

  // Si tras pedirlo no aparece, se olvida para que el hilo siga bajando solo.
  useEffect(() => {
    if (target && !loaded && missed === target.at) onArrived();
  }, [missed, loaded]);

  // El destino se olvida al apagarse la señal, para que los mensajes nuevos vuelvan a bajar el hilo.
  useEffect(() => {
    if (marked === null) return;
    const timer = window.setTimeout(() => {
      setMarked(null);
      onArrived();
    }, HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [marked, target?.at]);

  return marked;
}
