import type { Appointment } from '../../../types';
import { longDate } from '../../portal/format';
import { statusBadgeStyle, WEEKDAYS, type getMonthDays } from './comun';

type Props = {
  calendarDays: ReturnType<typeof getMonthDays>;
  apptsByDate: Map<string, Appointment[]>;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  todayStr: string;
};

export function VistaMes({ calendarDays, apptsByDate, selectedDate, setSelectedDate, todayStr }: Props) {
  return (
    <>
      <div className="grid grid-cols-7 border-b border-zinc-800 bg-zinc-950/60 text-center text-xs font-semibold text-zinc-400">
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
          const nombre = `${longDate(cell.dateStr)}: ${dayAppts.length} ${dayAppts.length === 1 ? 'evento' : 'eventos'}`;
          return (
            <button
              key={cell.dateStr}
              type="button"
              aria-label={nombre}
              aria-pressed={cell.dateStr === selectedDate}
              onClick={() => setSelectedDate(cell.dateStr)}
              className={`flex min-h-14 min-w-0 flex-col items-center gap-1 p-1 hover:bg-zinc-800/40 sm:min-h-24 sm:items-stretch ${cell.inMonth ? 'bg-zinc-900/30' : 'bg-zinc-950/50'}`}
            >
              <span className={`inline-flex h-6 w-6 items-center justify-center self-center rounded-full text-xs font-semibold sm:self-start ${
                cell.dateStr === selectedDate ? 'bg-amber-400 text-zinc-950' : isToday ? 'text-amber-300 ring-1 ring-amber-400' : cell.inMonth ? 'text-zinc-300' : 'text-zinc-500'
              }`}>
                {cell.day}
              </span>
              {dayAppts.length > 0 && <span className="text-xs font-bold text-amber-300 sm:hidden">{dayAppts.length}</span>}
              {dayAppts.slice(0, 2).map((a) => (
                <span key={a.id} className={`hidden truncate rounded border px-1 text-left text-xs font-medium sm:block ${statusBadgeStyle(a.status)}`}>
                  {a.time} {a.client_name || a.title}
                </span>
              ))}
              {dayAppts.length > 2 && <span className="hidden truncate text-left text-xs text-zinc-400 sm:block">+{dayAppts.length - 2} más</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}
