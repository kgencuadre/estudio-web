import { useEffect, useState } from 'react';
import { useCitas } from './agenda/useCitas';
import { useAutomatizaciones } from './automatizaciones/useAutomatizaciones';
import { useConversaciones } from './chats/useConversaciones';
import { useClientes } from './clientes/useClientes';
import { useCorreos } from './correos/useCorreos';
import { useGalerias } from './galerias/useGalerias';
import { useIA } from './ia/useIA';
import { usePaquetes } from './paquetes/usePaquetes';
import { useAvisos } from './useAvisos';
import { useDatos } from './useDatos';
import { useNavegacion } from './useNavegacion';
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

  const { tab, setTab } = useNavegacion(standaloneChat);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => setMobileMenuOpen(false), [tab]);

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
