import { on } from '../lib/modules';
import { t } from '../lib/terms';
import type { DashboardStats, Tab } from './comun';
import { activeMeta } from './menu';
import { esAtencion } from '../api';
import type { Sesion } from './useSesion';

interface HeaderProps {
  standaloneChat: boolean;
  tab: Tab;
  stats: DashboardStats | null;
  sesion: Sesion;
}

export function Header({ standaloneChat, tab, stats, sesion }: HeaderProps) {
  const { token, passkeyConfig, passkeyBusy, configureFaceId } = sesion;
  return (
        <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            {standaloneChat ? (
              <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-bold text-white">Bandeja<span className="hidden sm:inline"> de administración</span></h1>
                  <p className="hidden truncate text-xs text-zinc-400 sm:block">Agrega esta bandeja a inicio desde el menú del navegador.</p>
                </div>
                <a href="/admin?tab=chats" className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800">Panel completo</a>
                {token && !esAtencion() && !(passkeyConfig.registered && passkeyConfig.require_on_app_open) && <button type="button" onClick={configureFaceId} disabled={passkeyBusy} className="min-h-11 shrink-0 rounded-lg border border-amber-500/50 bg-amber-400 px-2.5 py-1.5 text-xs font-semibold text-zinc-950 disabled:opacity-60">{passkeyBusy ? 'Configurando…' : passkeyConfig.registered ? 'Activar Face ID' : 'Configurar Face ID'}</button>}
                {token && !esAtencion() && passkeyConfig.registered && passkeyConfig.require_on_app_open && <span className="shrink-0 text-xs text-emerald-300">Face ID activo</span>}
              </div>
            ) : <div className="flex items-center gap-3">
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
                  <span className="text-zinc-500">{t('{Clientes}')}: </span>
                  <span className="font-bold text-white">{stats.clients_count}</span>
                </div>
                {on('galerias') && <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/70 px-3 py-1.5">
                  <span className="text-zinc-500">Galerías: </span>
                  <span className="font-bold text-white">{stats.galleries_count}</span>
                </div>}
              </div>
            )}
          </div>
        </header>
  );
}
