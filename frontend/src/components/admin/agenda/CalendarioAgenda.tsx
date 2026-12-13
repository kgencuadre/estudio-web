import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Appointment } from '../../../types';
import { MONTH_NAMES, type AgendaTabProps, type getMonthDays, type Rango } from './comun';
import { VistaDias } from './VistaDias';
import { VistaMes } from './VistaMes';
import { VistaAnio, VistaTodo } from './VistasLargas';

type Props = Pick<AgendaTabProps, 'onEditAppt' | 'onDeleteAppt'> & {
  rangeMode: Rango;
  calCursor: { year: number; month: number };
  calendarRangeDates: string[];
  calendarDays: ReturnType<typeof getMonthDays>;
  yearMonths: { month: number; days: ReturnType<typeof getMonthDays> }[];
  apptsByDate: Map<string, Appointment[]>;
  allDateGroups: [string, Appointment[]][];
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  todayStr: string;
  resetCalendarToToday: () => void;
  shiftCalendarRange: (direction: -1 | 1) => void;
};

export function CalendarioAgenda({
  rangeMode, calCursor, calendarRangeDates, calendarDays, yearMonths, apptsByDate, allDateGroups,
  selectedDate, setSelectedDate, todayStr, resetCalendarToToday, shiftCalendarRange, onEditAppt, onDeleteAppt,
}: Props) {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-900/60">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <h3 className="text-sm font-bold text-white">
          {rangeMode === 'year' ? calCursor.year : rangeMode === 'all' ? 'Todos los años' : rangeMode === 'month' ? `${MONTH_NAMES[calCursor.month]} ${calCursor.year}` : calendarRangeDates.length === 1
            ? new Date(`${calendarRangeDates[0]}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
            : `${new Date(`${calendarRangeDates[0]}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })} – ${new Date(`${calendarRangeDates[calendarRangeDates.length - 1]}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })}`}
        </h3>
        <div className="flex items-center gap-1.5">
          {rangeMode !== 'all' && <button
            type="button"
            onClick={() => {
              resetCalendarToToday();
            }}
            className="min-h-11 min-w-11 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Hoy
          </button>}
          {rangeMode !== 'all' && <button
            type="button"
            onClick={() => shiftCalendarRange(-1)}
            aria-label="Anterior"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>}
          {rangeMode !== 'all' && <button
            type="button"
            onClick={() => shiftCalendarRange(1)}
            aria-label="Siguiente"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>}
        </div>
      </div>

      {rangeMode === 'today' || rangeMode === '3' || rangeMode === '7' ? (
        <VistaDias
          rangeMode={rangeMode} calendarRangeDates={calendarRangeDates} apptsByDate={apptsByDate}
          selectedDate={selectedDate} setSelectedDate={setSelectedDate} onEditAppt={onEditAppt} onDeleteAppt={onDeleteAppt}
        />
      ) : rangeMode === 'year' ? (
        <VistaAnio yearMonths={yearMonths} apptsByDate={apptsByDate} selectedDate={selectedDate} setSelectedDate={setSelectedDate} todayStr={todayStr} />
      ) : rangeMode === 'all' ? (
        <VistaTodo allDateGroups={allDateGroups} onEditAppt={onEditAppt} onDeleteAppt={onDeleteAppt} />
      ) : (
        <VistaMes
          calendarDays={calendarDays} apptsByDate={apptsByDate} selectedDate={selectedDate}
          setSelectedDate={setSelectedDate} todayStr={todayStr}
        />
      )}
    </div>
  );
}
