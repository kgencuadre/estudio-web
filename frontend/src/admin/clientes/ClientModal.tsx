import { Ventana } from '../Ventana';
import { CamposPropios } from '../CamposPropios';
import type { Package } from '../../types';
import { COLOR_OPTIONS } from '../comun';
import type { Clientes } from './useClientes';
import { t } from '../../lib/terms';

interface Props {
  clientes: Clientes;
  packages: Package[];
}

export function ClientModal(props: Props) {
  const { showClientModal, setShowClientModal, editingClientId, clientForm, setClientForm, handleSaveClient, ordersTotal } = props.clientes;
  const { packages } = props;
  return (
    <>
      {showClientModal && (
        <Ventana label={editingClientId ? t('Editar {Cliente}') : t('{Nuevo|Nueva:cliente} {Cliente}')} onClose={() => setShowClientModal(false)}>
          <form
            onSubmit={handleSaveClient}
            className="space-y-4 p-4 sm:p-6"
          >
            <h2 className="text-lg font-bold text-white">
              {editingClientId ? t('Editar {Cliente}') : t('{Nuevo|Nueva:cliente} {Cliente}')}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="text"
                value={clientForm.name}
                onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })}
                placeholder="Nombre completo *"
                aria-label="Nombre completo"
                className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                value={clientForm.phone}
                onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                placeholder="Teléfono / WhatsApp"
                aria-label="Teléfono / WhatsApp"
                className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="email"
                value={clientForm.email}
                onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                placeholder="Correo"
                aria-label="Correo"
                className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="date"
                aria-label={t('Fecha de {cita}')}
                value={clientForm.session_date}
                onChange={(e) => setClientForm({ ...clientForm, session_date: e.target.value })}
                className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <select
                aria-label={t('{Servicio} {comprado|comprada:servicio}')}
                value={clientForm.package_id}
                onChange={(e) => {
                  const pkg = packages.find((p) => String(p.id) === e.target.value);
                  setClientForm({
                    ...clientForm,
                    package_id: e.target.value,
                    // Los pedidos ya confirmados se siguen cobrando además del servicio.
                    total_amount: pkg ? String(pkg.price + ordersTotal) : clientForm.total_amount,
                    amount_paid: pkg ? String(pkg.price) : clientForm.amount_paid,
                  });
                }}
                className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="">{t('{Servicio} {comprado|comprada:servicio}')}</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={clientForm.amount_paid}
                  onChange={(e) => setClientForm({ ...clientForm, amount_paid: e.target.value })}
                  placeholder="Abonado ($)"
                  aria-label="Abonado ($)"
                  title="Monto abonado"
                  className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
                <input
                  type="number"
                  value={clientForm.total_amount}
                  onChange={(e) => setClientForm({ ...clientForm, total_amount: e.target.value })}
                  placeholder="Total ($)"
                  aria-label="Total ($)"
                  title="Precio total del servicio"
                  className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <CamposPropios entity="client" values={clientForm.extra} onChange={(extra) => setClientForm({ ...clientForm, extra })} />

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-zinc-400">Etiqueta de color:</span>
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setClientForm({ ...clientForm, color_tag: c.hex })}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full"
                  title={c.name}
                  aria-label={`Color ${c.name}`}
                  aria-pressed={clientForm.color_tag === c.hex}
                >
                  <span className={`h-6 w-6 rounded-full border-2 ${clientForm.color_tag === c.hex ? 'border-white scale-110' : 'border-transparent'}`} style={{ backgroundColor: c.hex }} />
                </button>
              ))}
              <input
                type="text"
                value={clientForm.tag_label}
                onChange={(e) => setClientForm({ ...clientForm, tag_label: e.target.value })}
                placeholder="Texto etiqueta (ej. Boda VIP)"
                aria-label="Texto etiqueta (ej. Boda VIP)"
                className="flex-1 min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white"
              />
            </div>

            <textarea
              rows={2}
              value={clientForm.notes}
              onChange={(e) => setClientForm({ ...clientForm, notes: e.target.value })}
              placeholder="Notas adicionales..."
              aria-label="Notas adicionales..."
              className="w-full min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClientModal(false)}
                className="min-h-11 rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950"
              >
                {editingClientId ? t('Actualizar {Cliente}') : t('Guardar {Cliente}')}
              </button>
            </div>
          </form>
        </Ventana>
      )}
    </>
  );
}
