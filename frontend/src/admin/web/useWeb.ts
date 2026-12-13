import { apiFetch } from '../../api';
import type { SiteContentData } from '../../components/admin/WebsiteContentTab';
import { applyTheme } from '../../ui/theme';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';

export function useWeb(datos: Datos, avisos: Avisos, standaloneChat: boolean) {
  const { setSiteSettings, setSiteSettingsDraft } = datos;
  const { runAction } = avisos;
  const saveSiteContent = async (content: SiteContentData) => {
    await runAction(async () => {
      const saved = await apiFetch<SiteContentData>('/api/admin/site-settings', {
        method: 'PUT', body: JSON.stringify(content),
      }, true);
      setSiteSettings(saved);
      setSiteSettingsDraft(saved);
      applyTheme('dark', saved.brand_color);
      document.title = standaloneChat ? `Bandeja | ${saved.studio_name}` : `Panel de administración | ${saved.studio_name}`;
    }, 'Contenido web guardado');
  };

  return {
    saveSiteContent,
  };
}

export type Web = ReturnType<typeof useWeb>;
