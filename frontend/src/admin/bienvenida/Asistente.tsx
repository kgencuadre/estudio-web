import { useEffect, useState } from 'react';
import { apiFetch, esAtencion } from '../../api';
import { Bienvenida } from './Bienvenida';
import type { Estado } from './datos';

/** Abre el asistente en una instalación nueva, o cuando se pide con /admin?asistente=1. */
export function Asistente() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [pedido] = useState(() => new URLSearchParams(window.location.search).has('asistente'));

  useEffect(() => {
    if (esAtencion()) return;
    let vivo = true;
    apiFetch<Estado>('/api/admin/setup', {}, true)
      .then((respuesta) => { if (vivo && (respuesta.pending || pedido)) setEstado(respuesta); })
      // Sin el estado no hay asistente, pero el panel sigue usable.
      .catch((error) => console.warn('No se pudo leer el estado del asistente', error));
    return () => { vivo = false; };
  }, [pedido]);

  if (!estado) return null;
  const cerrar = () => {
    setEstado(null);
    if (pedido) window.history.replaceState(null, '', '/admin?tab=settings');
  };
  return <Bienvenida estado={estado} cerrar={cerrar} />;
}
