import { Ventana } from '../Ventana';
import type { Paquetes } from './usePaquetes';
import { t } from '../../lib/terms';

interface Props {
  paquetes: Paquetes;
}

export function PackageModal(props: Props) {
  const { showPkgModal, setShowPkgModal, editingPkgId, pkgForm, setPkgForm, handleSavePackage } = props.paquetes;
  return (
    <>
      {showPkgModal && (
        <Ventana label={editingPkgId ? t('Editar {Servicio}') : t('{Nuevo|Nueva:servicio} {Servicio}')} onClose={() => setShowPkgModal(false)}>
          <form
            onSubmit={handleSavePackage}
            className="space-y-4 p-4 sm:p-6"
          >
            <h2 className="text-lg font-bold text-white">
              {editingPkgId ? t('Editar {Servicio}') : t('{Nuevo|Nueva:servicio} {Servicio}')}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="text"
                value={pkgForm.name}
                onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })}
                placeholder={t('Nombre {del|de la servicio} *')}
                aria-label={t('Nombre {del|de la servicio}')}
                className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <input
                required
                type="number"
                value={pkgForm.price}
                onChange={(e) => setPkgForm({ ...pkgForm, price: e.target.value })}
                placeholder="Precio *"
                aria-label="Precio"
                className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <textarea
              rows={2}
              value={pkgForm.description}
              onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })}
              placeholder='Descripción breve (qué incluye y para quién es)'
              aria-label='Descripción breve (qué incluye y para quién es)'
              className="w-full min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
            <textarea
              rows={2}
              value={pkgForm.deliverables}
              onChange={(e) => setPkgForm({ ...pkgForm, deliverables: e.target.value })}
              placeholder="Qué incluye (separado por comas)"
              aria-label="Qué incluye (separado por comas)"
              className="w-full min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
            <label className="flex min-h-11 items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={pkgForm.is_popular}
                onChange={(e) => setPkgForm({ ...pkgForm, is_popular: e.target.checked })}
                className="rounded border-zinc-700 bg-zinc-950"
              />
              Destacar como "Más elegido" en la web pública
            </label>
            <label className="flex min-h-11 items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={pkgForm.is_active}
                onChange={(e) => setPkgForm({ ...pkgForm, is_active: e.target.checked })}
                className="rounded border-zinc-700 bg-zinc-950"
              />
              {t('{Servicio} {activo|activa:servicio} (visible en la web y disponible para el chatbot)')}
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPkgModal(false)}
                className="min-h-11 rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950"
              >
                {editingPkgId ? t('Actualizar {Servicio}') : t('Guardar {Servicio}')}
              </button>
            </div>
          </form>
        </Ventana>
      )}
    </>
  );
}
