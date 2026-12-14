import { useMemo, useState } from 'react';
import type { Appointment } from '../../types';
import { BarraAgenda } from './agenda/BarraAgenda';
import { CalendarioAgenda } from './agenda/CalendarioAgenda';
import { getMonthDays, toLocalYMD, type AgendaTabProps, type FiltroEstado, type Rango, type Vista } from './agenda/comun';
import { DiaSeleccionado } from './agenda/DiaSeleccionado';
import { HorarioAtencion } from './agenda/HorarioAtencion';
import { SincronizarCalendarios } from './agenda/SincronizarCalendarios';
import { TarjetaCita } from './agenda/TarjetaCita';
import { t } from '../../lib/terms';
import { esAtencion } from '../../api';

export function AgendaTab({
  appointments,
  onNewAppt,
  onEditAppt,
  onDeleteAppt,
  onQuickStatus,
  onImportComplete,
}: AgendaTabProps) {
  const [view, setView] = useState<Vista>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FiltroEstado>('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [rangeMode, setRangeMode] = useState<Rango>('today');

  const todayStr = useMemo(() => toLocalYMD(new Date()), []);
  const [calCursor, setCalCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [rangeAnchor, setRangeAnchor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => toLocalYMD(new Date()));

  const stats = useMemo(() => {
    let upcoming = 0;
    let confirmed = 0;
    let pending = 0;
    let byBot = 0;
    for (const a of appointments) {
      if (a.date >= todayStr && a.status !== 'cancelada') upcoming++;
      if (a.status === 'confirmada') confirmed++;
      if (a.status === 'pendiente') pending++;
      if (a.created_by === 'bot') byBot++;
    }
    return { upcoming, confirmed, pending, byBot };
  }, [appointments, todayStr]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments.filter((a) => {
        if (statusFilter === 'bot' && a.created_by !== 'bot') return false;
        if (statusFilter !== 'all' && statusFilter !== 'bot' && a.status.toLowerCase() !== statusFilter) return false;
        if (employeeFilter !== 'all' && (a.assigned_to || '') !== employeeFilter) return false;
        if (!q) return true;
        const hay = `${a.title} ${a.client_name} ${a.phone} ${a.package_name} ${a.location} ${a.date}`.toLowerCase();
        return hay.includes(q);
      });
  }, [appointments, search, statusFilter, employeeFilter]);
  const employees = useMemo(() => [...new Set(appointments.map((a) => a.assigned_to?.trim()).filter((name): name is string => Boolean(name)))].sort((a, b) => a.localeCompare(b, 'es')), [appointments]);

  const rangeFiltered = useMemo(() => {
    const rangeEnd = new Date(rangeAnchor);
    if (rangeMode === '3') rangeEnd.setDate(rangeAnchor.getDate() + 2);
    if (rangeMode === '7') rangeEnd.setDate(rangeAnchor.getDate() + 6);
    return filtered.filter((a) => {
      if (rangeMode === 'all') return true;
      if (rangeMode === 'year') return a.date.slice(0, 4) === String(new Date().getFullYear());
      if (rangeMode === 'month') return a.date.startsWith(`${calCursor.year}-${String(calCursor.month + 1).padStart(2, '0')}-`);
      return a.date >= toLocalYMD(rangeAnchor) && a.date <= toLocalYMD(rangeEnd);
    }).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [filtered, rangeMode, rangeAnchor, calCursor]);

  const calendarFiltered = useMemo(() => rangeMode === 'year'
    ? filtered.filter((appointment) => appointment.date.startsWith(`${calCursor.year}-`))
    : rangeFiltered,
  [filtered, rangeFiltered, rangeMode, calCursor.year]);

  const grouped = useMemo(() => {
    const today: Appointment[] = [];
    const upcoming: Appointment[] = [];
    const past: Appointment[] = [];
    const anchorDay = toLocalYMD(rangeAnchor);
    for (const a of rangeFiltered) {
      if (a.date === anchorDay) today.push(a);
      else if (a.date > anchorDay) upcoming.push(a);
      else past.push(a);
    }
    past.reverse();
    return { today, upcoming, past };
  }, [rangeFiltered, rangeAnchor]);

  const calendarDays = useMemo(() => {
    return getMonthDays(calCursor.year, calCursor.month);
  }, [calCursor]);

  const yearMonths = useMemo(() => Array.from({ length: 12 }, (_, month) => ({ month, days: getMonthDays(calCursor.year, month) })), [calCursor.year]);

  const calendarRangeDates = useMemo(() => {
    const count = rangeMode === 'today' ? 1 : rangeMode === '3' ? 3 : rangeMode === '7' ? 7 : 0;
    return Array.from({ length: count }, (_, index) => {
      const date = new Date(rangeAnchor);
      date.setDate(rangeAnchor.getDate() + index);
      return toLocalYMD(date);
    });
  }, [rangeMode, rangeAnchor]);

  const apptsByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const a of calendarFiltered) {
      const list = map.get(a.date) ?? [];
      list.push(a);
      map.set(a.date, list);
    }
    return map;
  }, [calendarFiltered]);

  const allDateGroups = useMemo(() => [...apptsByDate.entries()].sort(([a], [b]) => a.localeCompare(b)), [apptsByDate]);

  const selectedDayAppts = useMemo(
    () => calendarFiltered.filter((appointment) => appointment.date === selectedDate),
    [calendarFiltered, selectedDate],
  );

  const shiftMonth = (delta: number) => {
    const d = new Date(calCursor.year, calCursor.month + delta, 1);
    const day = Number(selectedDate.slice(8, 10)) || 1;
    const keepDay = Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
    setSelectedDate(toLocalYMD(new Date(d.getFullYear(), d.getMonth(), keepDay)));
    setCalCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  const shiftYear = (delta: number) => {
    setCalCursor((cursor) => ({ ...cursor, year: cursor.year + delta }));
    const parts = selectedDate.split('-').map(Number);
    const year = (parts[0] || new Date().getFullYear()) + delta;
    const month = (parts[1] || 1) - 1;
    const day = Math.min(parts[2] || 1, new Date(year, month + 1, 0).getDate());
    setSelectedDate(toLocalYMD(new Date(year, month, day)));
  };

  const handleRangeChange = (value: Rango) => {
    setRangeMode(value);
    const now = new Date();
    setRangeAnchor(now);
    if (value === 'year') {
      setCalCursor({ year: now.getFullYear(), month: now.getMonth() });
      setSelectedDate(toLocalYMD(now));
    } else if (value === 'month') {
      setCalCursor({ year: now.getFullYear(), month: now.getMonth() });
      setSelectedDate(toLocalYMD(now));
    } else if (value === 'today' || value === '3' || value === '7') {
      setSelectedDate(toLocalYMD(new Date()));
    }
  };

  const resetCalendarToToday = () => {
    const now = new Date();
    setRangeAnchor(now);
    setCalCursor({ year: now.getFullYear(), month: now.getMonth() });
    setSelectedDate(toLocalYMD(now));
  };

  const shiftCalendarRange = (direction: -1 | 1) => {
    if (rangeMode === 'year') { shiftYear(direction); return; }
    if (rangeMode === 'all' || rangeMode === 'month') { shiftMonth(direction); return; }
    const step = rangeMode === 'today' ? 1 : rangeMode === '3' ? 3 : 7;
    const next = new Date(rangeAnchor);
    next.setDate(rangeAnchor.getDate() + step * direction);
    setRangeAnchor(next);
    setSelectedDate(toLocalYMD(next));
    setCalCursor({ year: next.getFullYear(), month: next.getMonth() });
  };

  const renderGroup = (title: string, items: Appointment[], accent = 'text-zinc-300') => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <h3 className={`text-xs font-bold uppercase tracking-wider ${accent}`}>{title}</h3>
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-300">
            {items.length}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {items.map((a) => <TarjetaCita key={a.id} a={a} onEditAppt={onEditAppt} onDeleteAppt={onDeleteAppt} onQuickStatus={onQuickStatus} />)}
        </div>
      </div>
    );
  };
  const hasVisibleItems = grouped.today.length + grouped.upcoming.length + grouped.past.length > 0;

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-3.5">
          <p className="text-xs text-zinc-400">{t('{Próximos|Próximas:cita} {citas}')}</p>
          <p className="mt-1 text-xl font-bold text-white">{stats.upcoming}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-3.5">
          <p className="text-xs text-zinc-400">Confirmadas</p>
          <p className="mt-1 text-xl font-bold text-emerald-400">{stats.confirmed}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-3.5">
          <p className="text-xs text-zinc-400">Pendientes</p>
          <p className="mt-1 text-xl font-bold text-amber-400">{stats.pending}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-3.5">
          <p className="text-xs text-zinc-400">Agendadas por IA</p>
          <p className="mt-1 text-xl font-bold text-sky-400">{stats.byBot}</p>
        </div>
      </div>
      <BarraAgenda
        appointments={appointments} onNewAppt={onNewAppt} search={search} setSearch={setSearch} view={view} setView={setView}
        rangeMode={rangeMode} handleRangeChange={handleRangeChange} statusFilter={statusFilter} setStatusFilter={setStatusFilter}
        employeeFilter={employeeFilter} setEmployeeFilter={setEmployeeFilter} employees={employees}
      />

      {/* View: List */}
      {view === 'list' && (
        !hasVisibleItems ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 py-14 text-center text-sm text-zinc-500">
            {rangeMode === 'today' ? 'No hay eventos para hoy.' : appointments.length === 0 ? t('No hay {citas} {agendados|agendadas:cita} todavía.') : 'No hay eventos en este rango o filtro.'}
          </div>
        ) : (
          <div className="space-y-6">
            {renderGroup('Hoy', grouped.today, 'text-amber-400')}
            {renderGroup(t('{Próximos|Próximas:cita} {citas}'), grouped.upcoming, 'text-emerald-400')}
            {renderGroup(t('{Citas} anteriores'), grouped.past, 'text-zinc-500')}
          </div>
        )
      )}

      {view === 'calendar' && (
        <CalendarioAgenda
          rangeMode={rangeMode} calCursor={calCursor} calendarRangeDates={calendarRangeDates} calendarDays={calendarDays}
          yearMonths={yearMonths} apptsByDate={apptsByDate} allDateGroups={allDateGroups} selectedDate={selectedDate}
          setSelectedDate={setSelectedDate} todayStr={todayStr} resetCalendarToToday={resetCalendarToToday}
          shiftCalendarRange={shiftCalendarRange} onEditAppt={onEditAppt} onDeleteAppt={onDeleteAppt}
        />
      )}

      {view === 'calendar' && ['month', 'year'].includes(rangeMode) && (
        <DiaSeleccionado
          selectedDate={selectedDate} selectedDayAppts={selectedDayAppts}
          onNewAppt={onNewAppt} onEditAppt={onEditAppt} onDeleteAppt={onDeleteAppt}
        />
      )}

      {!esAtencion() && <>
        <HorarioAtencion />
        <SincronizarCalendarios onImportComplete={onImportComplete} />
      </>}
    </div>
  );
}
