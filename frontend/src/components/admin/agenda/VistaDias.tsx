import { t } from '../../../lib/terms';
import { Trash2 } from 'lucide-react';
import type { Appointment } from '../../../types';
import type { AgendaTabProps, Rango } from './comun';

type Props = Pick<AgendaTabProps, 'onEditAppt' | 'onDeleteAppt'> & {
  rangeMode: Rango;
  calendarRangeDates: string[];
  apptsByDate: Map<string, Appointment[]>;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
};

export function VistaDias({ rangeMode, calendarRangeDates, apptsByDate, selectedDate, setSelectedDate, onEditAppt, onDeleteAppt }: Props) {
  return (
    <div className={`grid gap-3 p-3 sm:p-4 ${rangeMode === 'today' ? 'grid-cols-1' : rangeMode === '3' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-3 xl:grid-cols-7'}`}>
      {calendarRangeDates.map((date) => {
        const dayEvents = apptsByDate.get(date) ?? [];
        const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
        return <section key={date} className={`min-w-0 rounded-xl border p-2.5 ${selectedDate === date ? 'border-amber-400/50 bg-amber-400/[0.04]' : 'border-zinc-800 bg-zinc-950/40'}`}>
          <button type="button" onClick={() => setSelectedDate(date)} className="mb-2 flex min-h-11 w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 text-left">
            <span className={`min-w-0 flex-1 break-words text-sm font-semibold first-letter:uppercase leading-snug [overflow-wrap:anywhere] ${selectedDate === date ? 'text-amber-300' : 'text-zinc-100'}`}>{dateLabel}</span>
            <span className="shrink-0 text-xs text-zinc-400">{dayEvents.length} {dayEvents.length === 1 ? 'evento' : 'eventos'}</span>
          </button>
          <div className="min-w-0 space-y-1.5">
            {dayEvents.length ? dayEvents.map((appointment) => <div key={appointment.id} className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-1 rounded-lg border border-zinc-800/80 bg-zinc-950/70 ${rangeMode === '3' || rangeMode === '7' ? 'p-1.5' : 'p-2'}`}>
              <button type="button" onClick={() => onEditAppt(appointment)} className="min-h-11 min-w-0 rounded-md text-left hover:bg-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400">
                <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"><span className={`font-semibold tabular-nums text-amber-300 ${rangeMode === '7' ? 'text-xs' : 'text-sm'}`}>{appointment.time}</span><span className="text-xs text-zinc-400">{appointment.duration_minutes}m</span></span>
                <span className={`mt-1 block h-0.5 w-full rounded-full ${appointment.is_personal ? 'bg-violet-400' : appointment.status === 'cancelada' ? 'bg-red-400' : appointment.status === 'pendiente' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                <span className={`mt-1 line-clamp-2 block min-w-0 break-words font-medium leading-snug text-zinc-100 [overflow-wrap:anywhere] ${rangeMode === '7' ? 'text-xs' : 'text-sm'}`}>{appointment.title}</span>
                <span className={`mt-0.5 line-clamp-2 block min-w-0 break-words leading-snug text-zinc-400 [overflow-wrap:anywhere] ${rangeMode === '7' ? 'text-xs' : 'text-xs'}`}>{appointment.is_personal ? 'Personal' : appointment.client_name}{appointment.assigned_to ? ` · ${appointment.assigned_to}` : ''}{appointment.package_name ? ` · ${appointment.package_name}` : ''}</span>
                {appointment.notes && <span className={`mt-0.5 block min-w-0 break-words text-xs leading-snug text-zinc-400 [overflow-wrap:anywhere] ${rangeMode === '7' ? 'line-clamp-1' : 'line-clamp-2'}`} title={appointment.notes}>{appointment.notes}</span>}
              </button>
              <button type="button" onClick={() => onDeleteAppt(appointment.id)} title={t('Eliminar {cita}')} aria-label={`Eliminar ${appointment.title}`} className="min-h-11 min-w-11 rounded-md p-1.5 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-amber-400"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>) : <p className="rounded-lg border border-dashed border-zinc-800 px-2 py-3 text-center text-xs text-zinc-400">Sin eventos</p>}
          </div>
        </section>;
      })}
    </div>
  );
}
