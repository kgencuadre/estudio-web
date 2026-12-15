import { useState } from 'react';
import { apiFetch } from '../../api';
import type { SiteContentData } from '../../components/admin/WebsiteContentTab';
import { applyTheme } from '../../ui/theme';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';
import { useAvisoSinGuardar } from './sinGuardar';

export function useWeb(datos: Datos, avisos: Avisos, standaloneChat: boolean) {
  const { setSiteSettings, setSiteSettingsDraft } = datos;
  const { runAction } = avisos;
  const [cambios, setCambios] = useState<Partial<SiteContentData>>({});
  useAvisoSinGuardar(Object.keys(cambios).length > 0);

  const saveSiteContent = async () => {
    await runAction(async () => {
      const saved = await apiFetch<SiteContentData>('/api/admin/site-settings', {
        method: 'PUT', body: JSON.stringify(cambios),
      }, true);
      setCambios({});
      setSiteSettings(saved);
      setSiteSettingsDraft(saved);
      applyTheme(saved.site_theme, saved.brand_color);
      document.title = standaloneChat ? `Bandeja | ${saved.studio_name}` : `Panel de administración | ${saved.studio_name}`;
    }, 'Contenido web guardado');
  };

  return {
    cambios,
    setCambios,
    saveSiteContent,
  };
}

export type Web = ReturnType<typeof useWeb>;
