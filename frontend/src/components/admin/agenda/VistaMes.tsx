import type { Appointment } from '../../../types';
import { statusBadgeStyle, WEEKDAYS, type AgendaTabProps, type getMonthDays } from './comun';

type Props = Pick<AgendaTabProps, 'onEditAppt'> & {
  calendarDays: ReturnType<typeof getMonthDays>;
  apptsByDate: Map<string, Appointment[]>;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  todayStr: string;
};

export function VistaMes({ calendarDays, apptsByDate, selectedDate, setSelectedDate, todayStr, onEditAppt }: Props) {
  return (
    <>
      <div className="grid grid-cols-7 border-b border-zinc-800 bg-zinc-950/60 text-center text-[11px] font-semibold text-zinc-400">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 divide-x divide-y divide-zinc-800/70">
        {calendarDays.map((cell) => {
          const dayAppts = apptsByDate.get(cell.dateStr) ?? [];
          const isToday = cell.dateStr === todayStr;
          return (
            <div
              key={cell.dateStr}
              onClick={() => setSelectedDate(cell.dateStr)}
              className={`min-h-[96px] cursor-pointer p-1.5 transition hover:bg-zinc-800/40 ${
                cell.inMonth ? 'bg-zinc-900/30' : 'bg-zinc-950/50 text-zinc-600'
              }`}
            >
              <div className="mb-1 flex items-center justify-between px-1">
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                    cell.dateStr === selectedDate ? 'bg-amber-400 text-zinc-950' : isToday ? 'ring-1 ring-amber-400 text-amber-300' : cell.inMonth ? 'text-zinc-300' : 'text-zinc-600'
                  }`}
                >
                  {cell.day}
                </span>
              </div>
              <div className="space-y-1">
                {dayAppts.slice(0, 2).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditAppt(a);
                    }}
                    className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium transition hover:brightness-110 ${statusBadgeStyle(a.status)}`}
                    title={`${a.time} — ${a.title} (${a.client_name || 'Sin cliente'})`}
                  >
                    {a.time} {a.client_name || a.title}
                  </button>
                ))}
                {dayAppts.length > 2 && <p className="truncate px-1 text-[9px] text-zinc-400">+{dayAppts.length - 2} más</p>}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
