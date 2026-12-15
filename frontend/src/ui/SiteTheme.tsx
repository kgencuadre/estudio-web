import { useEffect } from 'react';
import { apiFetch } from '../api';
import { applyTheme, clearTheme } from './theme';

interface StudioTheme { content?: { site_theme?: string; brand_color?: string } }

/** Aplica el tema y el color de marca en todo el sitio, panel incluido. */
export function SiteTheme() {
  useEffect(() => {
    let live = true;
    const isPanel = window.location.pathname.startsWith('/admin');
    if (isPanel) document.documentElement.dataset.area = 'panel';
    apiFetch<StudioTheme>('/api/studio')
      .then(({ content }) => { if (live) applyTheme(content?.site_theme, content?.brand_color); })
      .catch((error) => console.warn('No se pudo cargar el tema; se usa el predeterminado.', error));
    return () => { live = false; delete document.documentElement.dataset.area; clearTheme(); };
  }, []);
  return null;
}
