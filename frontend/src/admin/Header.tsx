import { Menu } from 'lucide-react';
import type { DashboardStats, Tab } from './comun';
import { activeMeta } from './menu';
import type { Sesion } from './useSesion';

interface HeaderProps {
  standaloneChat: boolean;
  tab: Tab;
  stats: DashboardStats | null;
  sesion: Sesion;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
}

export function Header({ standaloneChat, tab, stats, sesion, mobileMenuOpen, setMobileMenuOpen }: HeaderProps) {
  const { token, passkeyConfig, passkeyBusy, configureFaceId } = sesion;
  return (
        <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            {standaloneChat ? (
              <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-bold text-white">Bandeja de administración</h1>
                  <p className="truncate text-[10px] text-zinc-400">Agrega esta bandeja a inicio desde el menú del navegador.</p>
                </div>
                <a href="/admin?tab=chats" className="shrink-0 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800">Panel completo</a>
                {token && !(passkeyConfig.registered && passkeyConfig.require_on_app_open) && <button type="button" onClick={configureFaceId} disabled={passkeyBusy} className="shrink-0 rounded-lg border border-amber-500/50 bg-amber-400 px-2.5 py-1.5 text-xs font-semibold text-zinc-950 disabled:opacity-60">{passkeyBusy ? 'Configurando…' : passkeyConfig.registered ? 'Activar Face ID' : 'Configurar Face ID'}</button>}
                {token && passkeyConfig.registered && passkeyConfig.require_on_app_open && <span className="shrink-0 text-[10px] text-emerald-300">Face ID activo</span>}
              </div>
            ) : <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú del panel"
                aria-controls="admin-mobile-nav"
                aria-expanded={mobileMenuOpen}
                className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:bg-zinc-800 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-base font-bold text-white sm:text-lg">{activeMeta[tab].title}</h1>
                <p className="hidden text-xs text-zinc-400 sm:block">{activeMeta[tab].subtitle}</p>
              </div>
            </div>}

            {!standaloneChat && stats && (
              <div className="hidden items-center gap-4 text-xs md:flex">
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/70 px-3 py-1.5">
                  <span className="text-zinc-500">Ingresos: </span>
                  <span className="font-bold text-emerald-400">${stats.total_revenue.toLocaleString()}</span>
                </div>
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/70 px-3 py-1.5">
                  <span className="text-zinc-500">Clientes: </span>
                  <span className="font-bold text-white">{stats.clients_count}</span>
                </div>
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/70 px-3 py-1.5">
                  <span className="text-zinc-500">Galerías: </span>
                  <span className="font-bold text-white">{stats.galleries_count}</span>
                </div>
              </div>
            )}
          </div>
        </header>
  );
}
