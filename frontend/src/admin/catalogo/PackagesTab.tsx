import { Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { Package } from '../../types';
import { t } from '../../lib/terms';

function packageDetails(p: Package): string[] {
  return [
    p.kind === 'producto' ? 'Producto' : t('{Servicio}'),
    p.category || '',
    p.duration_minutes ? `${p.duration_minutes} min` : '',
    p.stock == null ? '' : p.stock === 0 ? 'Sin existencias' : `Quedan ${p.stock}`,
  ].filter(Boolean);
}

interface PackagesTabProps {
  packages: Package[];
  onNewPackage: () => void;
  onEditPackage: (pkg: Package) => void;
  onDeletePackage: (id: number) => Promise<void>;
}

export function PackagesTab({ packages, onNewPackage, onEditPackage, onDeletePackage }: PackagesTabProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white">{t('{Servicios}')}</h2>
          <p className="text-xs text-zinc-400">
            {t('{Los|Las servicios} {activos|activas:servicio} aparecen en tu web y el chatbot {los|las:servicio} usa para vender.')}
          </p>
        </div>
        <button
          type="button"
          onClick={onNewPackage}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
        >
          <Plus className="h-4 w-4" /> {t('{Nuevo|Nueva:servicio} {Servicio}')}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {packages.map((p) => (
          <div
            key={p.id}
            className={`flex flex-col justify-between rounded-2xl border p-5 ${
              p.is_active ? 'border-zinc-800 bg-zinc-900/70' : 'border-zinc-800/50 bg-zinc-900/30 opacity-60'
            }`}
          >
            <div>
              {p.photo_url && <img src={p.photo_url} alt="" className="mb-3 h-36 w-full rounded-xl object-cover" />}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-white">{p.name}</h3>
                    {p.is_popular && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-semibold text-amber-300">
                        <Sparkles className="h-2.5 w-2.5" /> Más elegido
                      </span>
                    )}
                  </div>
                  {!p.is_active && (
                    <span className="mt-1 inline-block rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">
                      Oculto / Inactivo
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onEditPackage(p)}
                    title={t('Editar {servicio}')}
                    aria-label={`${t('Editar {servicio}')} ${p.name}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-amber-300"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePackage(p.id)}
                    title={t('Eliminar {servicio}')}
                    aria-label={`${t('Eliminar {servicio}')} ${p.name}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-1 text-xl font-bold text-amber-400">${Math.round(p.price).toLocaleString('es-CL')}</p>
              <p className="mt-1 text-xs text-zinc-400">{packageDetails(p).join(' · ')}</p>
              <p className="mt-2 text-xs text-zinc-400">{p.description}</p>
              <p className="mt-2 text-xs text-zinc-300">{p.deliverables}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
