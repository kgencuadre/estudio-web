import { useEffect, useState } from 'react';
import { useCitas } from './agenda/useCitas';
import { useAutomatizaciones } from './automatizaciones/useAutomatizaciones';
import { useConversaciones } from './chats/useConversaciones';
import { useClientes } from './clientes/useClientes';
import { isStandaloneAppDisplayMode, type Tab } from './comun';
import { useCorreos } from './correos/useCorreos';
import { useGalerias } from './galerias/useGalerias';
import { useIA } from './ia/useIA';
import { usePaquetes } from './paquetes/usePaquetes';
import { useAvisos } from './useAvisos';
import { useDatos } from './useDatos';
import { useSesion } from './useSesion';
import { useWeb } from './web/useWeb';

/** Estado completo del panel: vive aquí para que no se pierda al cambiar de módulo. */
export function usePanel(standaloneChat: boolean) {
  useEffect(() => {
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement('meta');
      robots.name = 'robots';
      document.head.appendChild(robots);
    }
    robots.content = 'noindex, nofollow';
    return () => {
      robots?.remove();
    };
  }, [standaloneChat]);

  const [tab, setTab] = useState<Tab>(() => {
    // iOS home-screen apps can keep the original /admin launch URL even after
    // the dedicated /admin-chat app is added. Open the inbox in either case.
    if (standaloneChat || isStandaloneAppDisplayMode()) return 'chats';
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('tab');
    if (params.has('conversation')) return 'chats';
    const validTabs: Tab[] = ['dashboard', 'clients', 'agenda', 'galleries', 'bookings', 'packages', 'chats', 'emails', 'messages', 'automations', 'ai', 'settings', 'website'];
    if (requested && validTabs.includes(requested as Tab)) return requested as Tab;
    return 'dashboard';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const avisos = useAvisos();
  const sesion = useSesion(standaloneChat, avisos.showToast);
  const datos = useDatos({ token: sesion.token, setToken: sesion.setToken, tab, standaloneChat, showToast: avisos.showToast });

  return {
    standaloneChat, tab, setTab, mobileMenuOpen, setMobileMenuOpen, avisos, sesion, datos,
    clientes: useClientes(datos, avisos, setTab),
    paquetes: usePaquetes(datos, avisos),
    citas: useCitas(datos, avisos),
    galerias: useGalerias(datos, avisos),
    chats: useConversaciones(datos, avisos),
    ia: useIA(datos, avisos),
    automatizaciones: useAutomatizaciones(datos, avisos),
    correos: useCorreos(datos, avisos),
    web: useWeb(datos, avisos, standaloneChat),
  };
}

export type Panel = ReturnType<typeof usePanel>;
