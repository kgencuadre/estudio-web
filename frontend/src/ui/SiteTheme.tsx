import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { apiFetch } from '../api';
import { applyTheme, clearTheme } from './theme';

interface StudioTheme { content?: { site_theme?: string; brand_color?: string } }

/** Aplica el tema a la web pública. El panel conserva su aspecto propio. */
export function SiteTheme() {
  const isPanel = useLocation().pathname.startsWith('/admin');
  useEffect(() => {
    if (isPanel) return;
    let live = true;
    apiFetch<StudioTheme>('/api/studio')
      .then(({ content }) => { if (live) applyTheme(content?.site_theme, content?.brand_color); })
      .catch((error) => console.warn('No se pudo cargar el tema; se usa el predeterminado.', error));
    return () => { live = false; clearTheme(); };
  }, [isPanel]);
  return null;
}
