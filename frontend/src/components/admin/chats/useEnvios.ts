import { useSyncExternalStore } from 'react';

/** Un envío que aún no está en el historial: en camino o fallido. */
export interface Envio { clientId: string; convId: number; text: string; file?: File; replyTo?: number; error: string | null }
export type Transporte = (envio: Envio) => Promise<void>;

// Fuera de React: cambiar de chat o de sección no pierde lo que falló.
let envios: readonly Envio[] = [];
const listeners = new Set<() => void>();

function publish(next: readonly Envio[]) {
  envios = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Lo que está en camino o falló solo vive en esta pestaña: el navegador pregunta antes de cerrarla.
window.addEventListener('beforeunload', (event) => {
  if (envios.length) event.preventDefault();
});

/** Si a ese chat le quedó algo sin enviar. */
export function useFallido(convId: number) {
  return useSyncExternalStore(subscribe, () => envios.some((item) => item.convId === convId && item.error !== null));
}

async function deliver(envio: Envio, transport: Transporte) {
  const rest = envios.filter((item) => item.clientId !== envio.clientId);
  publish([...rest, { ...envio, error: null }]);
  try {
    await transport(envio);
    publish(envios.filter((item) => item.clientId !== envio.clientId));
  } catch (err) {
    // Sin red el navegador solo dice "Failed to fetch".
    const error = err instanceof TypeError ? 'Sin conexión con el servidor.' : err instanceof Error ? err.message : 'Error desconocido.';
    publish(envios.map((item) => (item.clientId === envio.clientId ? { ...item, error } : item)));
  }
}

export function useEnvios(convId: number, transport: Transporte) {
  const all = useSyncExternalStore(subscribe, () => envios);
  return {
    pending: all.filter((item) => item.convId === convId),
    send: (text: string, file?: File, replyTo?: number) => {
      // No se usa randomUUID: por la red local (sin https) no existe.
      const clientId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      void deliver({ clientId, convId, text, file, replyTo, error: null }, transport);
    },
    retry: (envio: Envio) => void deliver(envio, transport),
    discard: (clientId: string) => publish(envios.filter((item) => item.clientId !== clientId)),
  };
}
