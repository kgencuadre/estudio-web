import { Link } from 'react-router-dom';
import { ArrowLeft, LogOut, X } from 'lucide-react';
import { IconoMarca } from '../components/IconoMarca';
import { on } from '../lib/modules';
import type { DriveConfigData } from '../components/admin/GalleriesTab';
import type { DashboardStats, Tab } from './comun';
import { grupos } from './menu';
import { esAtencion } from '../api';

interface SidebarProps {
  studioName: string;
  stats: DashboardStats | null;
  citas: number;
  sinLeer: number;
  driveCfg: DriveConfigData;
  tab: Tab;
  setTab: (tab: Tab) => void;
  setMobileMenuOpen: (open: boolean) => void;
  handleLogout: () => void;
}

export function Sidebar({ studioName, stats, citas, sinLeer, driveCfg, tab, setTab, setMobileMenuOpen, handleLogout }: SidebarProps) {
  const navGroups = grupos(stats, sinLeer, citas);
  return (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 shadow-lg shadow-amber-400/20">
              <IconoMarca className="h-5 w-5" />
            </div>
            <div>
              <p className="max-w-36 truncate text-sm font-bold tracking-tight text-white">{studioName || 'Studio Admin'}</p>
              <p className="text-xs text-zinc-400">Panel de Control</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Cerrar menú del panel"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Secciones del panel de administración" className="space-y-5">
          {navGroups.map((group) => (
            <div key={group.title}>
              <p className="mb-2 px-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-sm font-medium transition ${
                        active
                          ? 'bg-amber-400 text-zinc-950 shadow-sm'
                          : 'text-zinc-300 hover:bg-zinc-800/70 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                            active
                              ? 'bg-zinc-950/15 text-zinc-950'
                              : item.id === 'bookings'
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-3 border-t border-zinc-800/80 pt-4">
        {!esAtencion() && <div className="space-y-1.5 rounded-xl bg-zinc-950/80 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Gemini IA</span>
            <span className={stats?.gemini_configured ? 'font-medium text-emerald-400' : 'text-amber-400'}>
              {stats?.gemini_configured ? '● Activo' : '● Modo local'}
            </span>
          </div>
          {on('galerias') && (
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Google Drive</span>
            <span className={driveCfg.connected ? 'font-medium text-emerald-400' : 'text-zinc-400'}>
              {driveCfg.connected ? '● Conectado' : '● Local'}
            </span>
          </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">WhatsApp</span>
            <span className={stats?.whatsapp_configured ? 'font-medium text-emerald-400' : 'text-zinc-400'}>
              {stats?.whatsapp_configured ? '● Conectado' : '● Simulador'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Instagram</span>
            <span className={stats?.instagram_configured ? 'font-medium text-pink-400' : 'text-zinc-400'}>
              {stats?.instagram_configured ? '● Conectado' : '● Simulador'}
            </span>
          </div>
        </div>}

        <div className="flex items-center gap-2">
          <Link
            to="/"
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Web
          </Link>
          <button
            onClick={handleLogout}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-xs font-medium text-zinc-400 hover:bg-red-500/10 hover:text-red-300"
          >
            <LogOut className="h-3.5 w-3.5" /> Salir
          </button>
        </div>
      </div>
    </div>
  );
}
