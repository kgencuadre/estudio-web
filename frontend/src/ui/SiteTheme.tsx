import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { apiFetch } from '../api';
import { applyTheme, clearTheme } from './theme';

interface StudioTheme { content?: { site_theme?: string; brand_color?: string } }

/** Aplica el color de marca en todo el sitio. El panel solo está dibujado en oscuro. */
export function SiteTheme() {
  const isPanel = useLocation().pathname.startsWith('/admin');
  useEffect(() => {
    let live = true;
    apiFetch<StudioTheme>('/api/studio')
      .then(({ content }) => { if (live) applyTheme(isPanel ? 'dark' : content?.site_theme, content?.brand_color); })
      .catch((error) => console.warn('No se pudo cargar el tema; se usa el predeterminado.', error));
    return () => { live = false; clearTheme(); };
  }, [isPanel]);
  return null;
}
