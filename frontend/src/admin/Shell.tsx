import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, LayoutDashboard, Menu, MessageSquare, Users } from 'lucide-react';
import type { Tab } from './comun';

const ACCESOS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: 'dashboard', label: 'Inicio', icon: LayoutDashboard },
  { id: 'chats', label: 'Chats', icon: MessageSquare },
  { id: 'agenda', label: 'Agenda', icon: Calendar },
  { id: 'clients', label: 'Clientes', icon: Users },
];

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
  const ancho = tab === 'emails' || tab === 'ai' ? 'max-w-[1600px]' : 'max-w-6xl';
  const hueco = chats
    ? `min-h-0 overflow-hidden ${standaloneChat || threadOpen ? '' : 'max-lg:pb-[calc(3.75rem+env(safe-area-inset-bottom))]'} ${threadOpen && !standaloneChat ? 'md:max-lg:pb-[calc(3.75rem+env(safe-area-inset-bottom))]' : ''}`
    : `${ancho} px-5 pt-6 pb-24 lg:pb-6`;

  return (
    <div className={`flex bg-zinc-950 text-zinc-100 ${chats ? 'h-screen h-[100dvh] overflow-hidden' : 'min-h-screen'}`}>
      {!standaloneChat && <aside className="sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r border-zinc-800/80 bg-zinc-900/60 lg:block">
        {sidebar}
      </aside>}

      {!standaloneChat && menuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div aria-hidden="true" className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <aside id="admin-mobile-nav" className="relative z-10 h-full w-60 overflow-y-auto border-r border-zinc-800 bg-zinc-900">
            {sidebar}
          </aside>
        </div>
      )}

      <div className={`flex min-w-0 flex-1 flex-col overflow-x-clip ${chats ? 'min-h-0' : ''}`}>
        {header}
        <main className={`mx-auto w-full flex-1 ${hueco}`}>
          {children}
        </main>
      </div>

      {!standaloneChat && (
        <nav aria-label="Navegación principal" className={`fixed inset-x-0 bottom-0 z-40 grid h-[calc(3.75rem+env(safe-area-inset-bottom))] grid-cols-5 border-t border-zinc-800 bg-zinc-950 pb-[env(safe-area-inset-bottom)] lg:hidden ${threadOpen ? 'max-md:hidden' : ''}`}>
          {ACCESOS.map((item) => (
            <Acceso key={item.id} label={item.label} icon={item.icon} active={tab === item.id} onClick={() => setTab(item.id)} />
          ))}
          <Acceso
            label="Más" icon={Menu} active={!ACCESOS.some((item) => item.id === tab)} onClick={() => setMenuOpen(true)}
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
