import { t } from '../lib/terms';
import { useEffect, useState } from 'react';
import { Ventana } from './Ventana';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, LayoutDashboard, Menu, MessageSquare, PanelLeftClose, PanelLeftOpen, Users } from 'lucide-react';
import type { Tab } from './comun';
import { tabOn } from './menu';

const ACCESOS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: 'dashboard', label: 'Inicio', icon: LayoutDashboard },
  { id: 'chats', label: 'Chats', icon: MessageSquare },
  { id: 'agenda', label: 'Agenda', icon: Calendar },
  { id: 'clients', label: t('{Clientes}'), icon: Users },
];
const CLAVE_PLEGADO = 'admin_menu_plegado';
const visibles = () => ACCESOS.filter((item) => tabOn(item.id));

interface ShellProps {
  standaloneChat: boolean;
  tab: Tab;
  setTab: (tab: Tab) => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  sidebar: ReactNode;
  header: ReactNode;
  children: ReactNode;
}

/** Marco del panel: menú lateral en computador y barra inferior en celular. */
export function Shell({ standaloneChat, tab, setTab, menuOpen, setMenuOpen, sidebar, header, children }: ShellProps) {
  const [params] = useSearchParams();
  const chats = standaloneChat || tab === 'chats';
  // Con un chat abierto en el celular, la barra deja todo el alto a la conversación.
  const threadOpen = params.has('conversation');
  const [plegado, setPlegado] = useState(() => localStorage.getItem(CLAVE_PLEGADO) === '1');
  const alternarMenu = () => setPlegado((actual) => {
    localStorage.setItem(CLAVE_PLEGADO, actual ? '0' : '1');
    return !actual;
  });
  // El tablero usa todo el ancho para que quepan las columnas sin desplazarse.
  const ancho = tab === 'tablero' ? 'max-w-none' : tab === 'emails' || tab === 'ai' ? 'max-w-[1600px]' : 'max-w-6xl';
  const hueco = chats
    ? `min-h-0 overflow-hidden ${standaloneChat || threadOpen ? '' : 'max-lg:pb-[calc(3.75rem+env(safe-area-inset-bottom))]'} ${threadOpen && !standaloneChat ? 'md:max-lg:pb-[calc(3.75rem+env(safe-area-inset-bottom))]' : ''}`
    : `${ancho} ${tab === 'tablero' ? 'px-2 pt-3 sm:px-3' : 'px-5 pt-6'} pb-24 lg:pb-6`;

  // Al pasar a pantalla ancha el menú lateral ya está a la vista: la ventana se cierra.
  useEffect(() => {
    const ancha = window.matchMedia('(min-width: 1024px)');
    const cerrar = () => { if (ancha.matches) setMenuOpen(false); };
    ancha.addEventListener('change', cerrar);
    return () => ancha.removeEventListener('change', cerrar);
  }, [setMenuOpen]);

  return (
    <div className={`flex bg-zinc-950 text-zinc-100 ${chats ? 'h-dvh overflow-hidden' : 'min-h-screen'}`}>
      {!standaloneChat && !plegado && <aside className="sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r border-zinc-800/80 bg-zinc-900/60 lg:block">
        {sidebar}
      </aside>}

      {!standaloneChat && (
        <button type="button" onClick={alternarMenu} aria-pressed={plegado}
          aria-label={plegado ? 'Mostrar el menú lateral' : 'Ocultar el menú lateral'}
          title={plegado ? 'Mostrar el menú' : 'Ocultar el menú'}
          className={`fixed top-3 z-40 hidden h-11 w-11 items-center justify-center rounded-ui-sm border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white lg:flex ${plegado ? 'left-2' : 'left-[13.25rem]'}`}>
          {plegado ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
        </button>
      )}

      {!standaloneChat && menuOpen && (
        <Ventana cierraFuera label="Menú" onClose={() => setMenuOpen(false)} forma="m-0 h-dvh max-h-none w-60 max-w-full border-r border-zinc-800 lg:hidden">
          <aside id="admin-mobile-nav">{sidebar}</aside>
        </Ventana>
      )}

      <div className={`flex min-w-0 flex-1 flex-col overflow-x-clip ${chats ? 'min-h-0' : ''} ${plegado && !standaloneChat ? 'lg:pl-12' : ''}`}>
        {header}
        <main className={`mx-auto w-full flex-1 ${hueco}`}>
          {children}
        </main>
      </div>

      {!standaloneChat && (
        <nav aria-label="Navegación principal" className={`fixed inset-x-0 bottom-0 z-40 grid h-[calc(3.75rem+env(safe-area-inset-bottom))] auto-cols-fr grid-flow-col border-t border-zinc-800 bg-zinc-950 pb-[env(safe-area-inset-bottom)] lg:hidden ${threadOpen ? 'max-md:hidden' : ''}`}>
          {visibles().map((item) => (
            <Acceso key={item.id} label={item.label} icon={item.icon} active={tab === item.id} onClick={() => setTab(item.id)} />
          ))}
          <Acceso
            label="Más" icon={Menu} active={!visibles().some((item) => item.id === tab)} onClick={() => setMenuOpen(true)}
            menu={{ 'aria-controls': 'admin-mobile-nav', 'aria-expanded': menuOpen }}
          />
        </nav>
      )}
    </div>
  );
}

interface AccesoProps {
  label: string;
  icon: typeof Users;
  active: boolean;
  onClick: () => void;
  menu?: { 'aria-controls': string; 'aria-expanded': boolean };
}

function Acceso({ label, icon: Icon, active, onClick, menu }: AccesoProps) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'page' : undefined} {...menu}
      className={`flex min-w-0 flex-col items-center justify-center gap-1 text-xs font-medium ${active ? 'text-amber-300' : 'text-zinc-400 hover:text-white'}`}>
      <Icon className="h-5 w-5" aria-hidden="true" />
      {label}
    </button>
  );
}
