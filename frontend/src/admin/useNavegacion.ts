import { useEffect } from 'react';
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { isStandaloneAppDisplayMode, type Tab } from './comun';
import { tabOn } from './menu';
import { esAtencion } from '../api';

const TABS: readonly Tab[] = ['dashboard', 'clients', 'agenda', 'galleries', 'bookings', 'packages', 'chats', 'calls', 'emails', 'messages', 'automations', 'ai', 'settings', 'website', 'pedidos', 'seguimiento', 'tablero', 'estadisticas'];

/** El módulo abierto sale de la dirección: así funcionan el botón atrás y recargar. */
export function useNavegacion(standaloneChat: boolean) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { key } = useLocation();
  const navigationType = useNavigationType();

  const requested = params.get('tab') as Tab | null;
  // Una app instalada en iOS puede abrirse siempre en /admin: al arrancarla se entra a la bandeja.
  const appRecienAbierta = key === 'default' && (!requested || requested === 'dashboard') && isStandaloneAppDisplayMode();
  const tab: Tab = standaloneChat || appRecienAbierta || params.has('conversation')
    ? 'chats'
    : requested && TABS.includes(requested) && tabOn(requested) ? requested : esAtencion() ? 'chats' : 'dashboard';

  useEffect(() => {
    if (navigationType === 'PUSH') window.scrollTo(0, 0);
  }, [key, navigationType]);

  const setTab = (next: Tab) => {
    if (next !== tab || params.has('conversation')) navigate(`/admin?tab=${next}`);
  };

  return { tab, setTab };
}
