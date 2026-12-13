import { t } from '../../../lib/terms';
import { Trash2 } from 'lucide-react';
import type { Appointment } from '../../../types';
import { MONTH_NAMES, WEEKDAYS, type AgendaTabProps, type getMonthDays } from './comun';

interface AnioProps {
  yearMonths: { month: number; days: ReturnType<typeof getMonthDays> }[];
  apptsByDate: Map<string, Appointment[]>;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  todayStr: string;
}

export function VistaAnio({ yearMonths, apptsByDate, selectedDate, setSelectedDate, todayStr }: AnioProps) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(19.5rem,1fr))] gap-3 p-1 sm:p-3">
      {yearMonths.map(({ month, days }) => <section key={month} className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-950/50 py-2">
        <h4 className="mb-2 text-center text-xs font-semibold text-zinc-200">{MONTH_NAMES[month]}</h4>
        <div className="grid grid-cols-7 text-center text-xs font-medium text-zinc-500">{WEEKDAYS.map((day) => <span key={day}>{day.slice(0, 1)}</span>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-y-0.5">
          {days.map((cell) => {
            const eventCount = apptsByDate.get(cell.dateStr)?.length || 0;
            if (!cell.inMonth) return <span key={cell.dateStr} />;
            return <button key={cell.dateStr} type="button" onClick={() => setSelectedDate(cell.dateStr)} title={eventCount ? `${eventCount} evento(s)` : cell.dateStr} className={`relative min-h-11 min-w-0 rounded text-xs ${cell.dateStr === selectedDate ? 'bg-amber-400 font-bold text-zinc-950' : 'text-zinc-300 hover:bg-zinc-800'}`}>
              {cell.day}{eventCount > 0 && cell.dateStr !== todayStr && <span className="absolute right-0 bottom-0 left-0 mx-auto h-1 w-1 rounded-full bg-emerald-400" />}
            </button>;
          })}
        </div>
      </section>)}
    </div>
  );
}

type TodoProps = Pick<AgendaTabProps, 'onEditAppt' | 'onDeleteAppt'> & { allDateGroups: [string, Appointment[]][] };

export function VistaTodo({ allDateGroups, onEditAppt, onDeleteAppt }: TodoProps) {
  return (
    <div className="divide-y divide-zinc-800">
      {allDateGroups.map(([date, dayEvents]) => <section key={date} className="grid gap-2 p-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4 sm:p-4">
        <h4 className="text-sm font-semibold capitalize text-zinc-200">{new Date(`${date}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h4>
        <div className="min-w-0 space-y-1.5">{dayEvents.map((appointment) => <div key={appointment.id} className="flex min-w-0 items-center gap-1 rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2 py-2"><button type="button" onClick={() => onEditAppt(appointment)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"><span className="w-12 shrink-0 text-sm font-semibold tabular-nums text-amber-300">{appointment.time}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm text-zinc-100">{appointment.title} <span className="text-xs text-zinc-400">{appointment.is_personal ? '· Personal' : `· ${appointment.client_name}`}{appointment.assigned_to ? ` · ${appointment.assigned_to}` : ''}</span></span>{appointment.notes && <span className="block truncate text-xs text-zinc-500" title={appointment.notes}>{appointment.notes}</span>}</span><span className="shrink-0 text-xs text-zinc-500">{appointment.duration_minutes}m</span></button><button type="button" onClick={() => onDeleteAppt(appointment.id)} title={t('Eliminar {cita}')} aria-label={`Eliminar ${appointment.title}`} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div>
      </section>)}
      {!allDateGroups.length && <p className="p-8 text-center text-sm text-zinc-500">No hay eventos con este filtro.</p>}
    </div>
  );
}
