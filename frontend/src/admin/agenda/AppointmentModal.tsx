import type { Appointment, Client } from '../../types';
import { Ventana } from '../Ventana';
import { CamposPropios } from '../CamposPropios';
import { choque } from './choques';
import { avisoDeHorario, useHorario } from './horario';
import type { Citas } from './useCitas';
import { t } from '../../lib/terms';

interface Props {
  citas: Citas;
  clients: Client[];
  appointments: Appointment[];
}

function Avisos({ citas, appointments }: Pick<Props, 'citas' | 'appointments'>) {
  const { horario } = useHorario();
  const avisos = [choque(appointments, citas.apptForm, citas.editingApptId), avisoDeHorario(horario, citas.apptForm.date)].filter(Boolean);
  if (!avisos.length) return null;
  return (
    <div role="alert" className="space-y-1 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">
      {avisos.map((aviso) => <p key={aviso}>{aviso}</p>)}
    </div>
  );
}

export function AppointmentModal(props: Props) {
  const { showApptModal, setShowApptModal, editingApptId, apptForm, setApptForm, handleSaveAppt } = props.citas;
  const { clients } = props;
  return (
    <>
      {showApptModal && (
        <Ventana label={editingApptId ? t('Editar {Cita}') : t('{Nuevo|Nueva:cita} {Cita} en Agenda')} onClose={() => setShowApptModal(false)}>
          <form
            onSubmit={handleSaveAppt}
            className="space-y-4 p-4 sm:p-6"
          >
            <h2 className="text-lg font-bold text-white">
              {editingApptId ? t('Editar {Cita}') : t('{Nuevo|Nueva:cita} {Cita} en Agenda')}
            </h2>
            <label className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 p-3 text-sm text-zinc-200">
              <input type="checkbox" checked={apptForm.is_personal} onChange={(e) => setApptForm({ ...apptForm, is_personal: e.target.checked, client_id: e.target.checked ? null : apptForm.client_id })} /> Bloqueo / evento personal (no requiere cliente)
            </label>
            <input
              required
              type="text"
              value={apptForm.title}
              onChange={(e) => setApptForm({ ...apptForm, title: e.target.value })}
              placeholder={t('Título (ej. {Cita} - Sofía) *')}
              aria-label="Título"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 px-3 py-2 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              {!apptForm.is_personal && <select required aria-label={t('{Cliente}')} value={apptForm.client_id ?? ''} onChange={(e) => {
                const client = clients.find((c) => c.id === Number(e.target.value));
                setApptForm({ ...apptForm, client_id: client?.id ?? null, client_name: client?.name ?? '', phone: client?.phone ?? '', package_name: client?.package_name ?? '' });
              }} className="col-span-2 rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 px-3 py-2 text-sm text-white">
                <option value="">{t('Selecciona {un|una:cliente} {cliente} {registrado|registrada:cliente} *')}</option>
                {clients.map((client) => <option key={client.id} value={client.id}>{client.name} · {client.phone || client.email || 'sin teléfono'}</option>)}
              </select>}
              {!apptForm.is_personal && <p className="col-span-2 -mt-2 text-xs text-zinc-400">{t('Teléfono y {servicio} se completan con la ficha {del|de la cliente}.')}</p>}
              <input
                required
                type="date"
                aria-label="Fecha"
                value={apptForm.date}
                onChange={(e) => setApptForm({ ...apptForm, date: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 px-3 py-2 text-sm text-white"
              />
              <input
                type="time"
                aria-label="Hora"
                value={apptForm.time}
                onChange={(e) => setApptForm({ ...apptForm, time: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 px-3 py-2 text-sm text-white"
              />
              <label className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-300">Duración
                <select value={apptForm.duration_minutes} onChange={(e) => setApptForm({ ...apptForm, duration_minutes: Number(e.target.value) })} className="min-w-0 flex-1 bg-transparent text-sm text-white">
                  {[30, 45, 60, 90, 120, 180, 240].map((minutes) => <option key={minutes} value={minutes} className="bg-zinc-900">{minutes < 60 ? `${minutes} min` : `${minutes / 60} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`}</option>)}
                </select>
              </label>
              <input
                type="text"
                value={apptForm.package_name}
                onChange={(e) => setApptForm({ ...apptForm, package_name: e.target.value })}
                placeholder={t('{Servicio}')}
                aria-label={t('{Servicio}')}
                className="rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 px-3 py-2 text-sm text-white"
              />
              <select
                aria-label="Estado"
                value={apptForm.status}
                onChange={(e) => setApptForm({ ...apptForm, status: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 px-3 py-2 text-sm text-white"
              >
                <option value="pendiente">Pendiente</option>
                <option value="confirmada">Confirmada</option>
                <option value="completada">Completada</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>
            <input
              type="text"
              value={apptForm.location}
              onChange={(e) => setApptForm({ ...apptForm, location: e.target.value })}
              placeholder={t('Ubicación / {Negocio} / Dirección')}
              aria-label={t('Ubicación / {Negocio} / Dirección')}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              value={apptForm.assigned_to}
              onChange={(e) => setApptForm({ ...apptForm, assigned_to: e.target.value })}
              placeholder="Empleado / fotógrafo asignado (opcional)"
              aria-label="Empleado / fotógrafo asignado"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 px-3 py-2 text-sm text-white"
            />
            <textarea
              rows={2}
              value={apptForm.notes}
              onChange={(e) => setApptForm({ ...apptForm, notes: e.target.value })}
              placeholder="Notas..."
              aria-label="Notas"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 min-h-11 px-3 py-2 text-sm text-white"
            />
            {!apptForm.is_personal && <CamposPropios entity="appointment" values={apptForm.extra} onChange={(extra) => setApptForm({ ...apptForm, extra })} />}
            <Avisos citas={props.citas} appointments={props.appointments} />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowApptModal(false)}
                className="rounded-xl border border-zinc-700 min-h-11 px-4 py-2 text-sm text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-amber-400 min-h-11 px-4 py-2 text-sm font-semibold text-zinc-950"
              >
                {editingApptId ? t('Actualizar {Cita}') : t('Guardar {Cita}')}
              </button>
            </div>
          </form>
        </Ventana>
      )}
    </>
  );
}
