import { useEffect, useState } from 'react';
import { applyTheme } from '../ui/theme';
import type { SiteContentData } from './admin/WebsiteContentTab';

/** Mensajes entre el editor del panel y la web que muestra dentro de un iframe. */
export const PREVIA_BORRADOR = 'vista-previa:borrador';
export const PREVIA_LISTA = 'vista-previa:lista';

const esVistaPrevia = () => window.parent !== window && new URLSearchParams(window.location.search).get('vista') === 'previa';

/** Contenido sin guardar que manda el panel; `null` en la web normal. */
export function useBorradorPrevio(): SiteContentData | null {
  const [borrador, setBorrador] = useState<SiteContentData | null>(null);

  useEffect(() => {
    if (!esVistaPrevia()) return undefined;
    const recibir = (event: MessageEvent) => {
      // Solo se acepta lo que envía el propio panel, desde la misma web.
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      if (event.data?.type === PREVIA_BORRADOR) setBorrador(event.data.content as SiteContentData);
    };
    window.addEventListener('message', recibir);
    window.parent.postMessage({ type: PREVIA_LISTA }, window.location.origin);
    return () => window.removeEventListener('message', recibir);
  }, []);

  useEffect(() => {
    if (borrador) applyTheme(borrador.site_theme, borrador.brand_color);
  }, [borrador]);

  return borrador;
}
