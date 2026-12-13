import { t } from '../../../lib/terms';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { Appointment } from '../../../types';
import type { AgendaTabProps } from './comun';

type Props = Pick<AgendaTabProps, 'onNewAppt' | 'onEditAppt' | 'onDeleteAppt'> & {
  selectedDate: string;
  selectedDayAppts: Appointment[];
};

export function DiaSeleccionado({ selectedDate, selectedDayAppts, onNewAppt, onEditAppt, onDeleteAppt }: Props) {
  return (
    <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-white first-letter:uppercase">{new Date(`${selectedDate}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
          <p className="mt-0.5 text-xs text-zinc-400">{selectedDayAppts.length} {selectedDayAppts.length === 1 ? 'evento' : 'eventos'}</p>
        </div>
        <div className="flex w-full min-w-0 flex-wrap gap-2 sm:w-auto">
          <button type="button" onClick={() => onNewAppt(selectedDate, true)} className="min-h-11 min-w-0 flex-1 whitespace-normal rounded-lg border border-zinc-700 px-3 py-2 text-center text-xs leading-tight text-zinc-200 hover:bg-zinc-800 sm:flex-initial">Bloqueo personal</button>
          <button type="button" onClick={() => onNewAppt(selectedDate)} className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 whitespace-normal rounded-lg bg-amber-400 px-3 py-2 text-center text-xs font-semibold leading-tight text-zinc-950 sm:flex-initial"><Plus className="h-3.5 w-3.5 shrink-0" />{t('{Nuevo|Nueva:cita} {cita}')}</button>
        </div>
      </header>
      {selectedDayAppts.length ? <div className="divide-y divide-zinc-800">
        {selectedDayAppts.map((appointment) => <div key={appointment.id} className="flex items-start gap-1 px-2 py-2 hover:bg-zinc-800/50">
          <button type="button" onClick={() => onEditAppt(appointment)} className="flex min-w-0 flex-1 items-start gap-3 px-2 py-1 text-left">
            <span className="w-14 shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-amber-300">{appointment.time}</span>
            <span className={`mt-1 h-10 w-1 shrink-0 rounded-full ${appointment.is_personal ? 'bg-violet-400' : appointment.status === 'cancelada' ? 'bg-red-400' : appointment.status === 'pendiente' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
            <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold leading-snug text-zinc-100 [overflow-wrap:anywhere]">{appointment.title}</span><span className="mt-0.5 block break-words text-xs leading-snug text-zinc-400 [overflow-wrap:anywhere]">{appointment.is_personal ? 'Personal' : appointment.client_name}{appointment.assigned_to ? ` · ${appointment.assigned_to}` : ''}{appointment.location ? ` · ${appointment.location}` : ''}</span><span className="mt-0.5 block break-words text-xs text-zinc-400 [overflow-wrap:anywhere]">{appointment.duration_minutes} min{appointment.package_name ? ` · ${appointment.package_name}` : ''}</span>{appointment.notes && <span className="mt-1 block whitespace-pre-wrap break-words text-xs text-zinc-400 [overflow-wrap:anywhere]">{appointment.notes}</span>}</span>
            <Pencil className="mt-1 h-4 w-4 shrink-0 text-zinc-400" />
          </button><button type="button" onClick={() => onDeleteAppt(appointment.id)} title={t('Eliminar {cita}')} aria-label={`Eliminar ${appointment.title}`} className="mt-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-zinc-400 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 className="h-4 w-4" /></button>
        </div>)}
      </div> : <p className="px-4 py-8 text-center text-sm text-zinc-400">No hay eventos para este día con el filtro seleccionado.</p>}
    </section>
  );
}
