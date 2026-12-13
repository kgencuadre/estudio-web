import { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
  Link,
  Upload,
  RefreshCw,
  Trash,
} from 'lucide-react';
import type { Appointment } from '../../types';
import { apiFetch } from '../../api';

interface AgendaTabProps {
  appointments: Appointment[];
  onNewAppt: (presetDate?: string, personal?: boolean) => void;
  onEditAppt: (appt: Appointment) => void;
  onDeleteAppt: (id: number) => Promise<void>;
  onQuickStatus: (id: number, status: string) => Promise<void>;
  onImportComplete: () => Promise<void>;
}

interface CalendarFeed {
  id: number;
  url: string;
  title: string;
  last_synced_at: string | null;
  last_error: string;
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function toLocalYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonthDays(year: number, month: number) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const offset = (first.getDay() + 6) % 7;
  const days: { dateStr: string; day: number; inMonth: boolean }[] = [];
  for (let i = offset - 1; i >= 0; i--) {
    const date = new Date(year, month, -i);
    days.push({ dateStr: toLocalYMD(date), day: date.getDate(), inMonth: false });
  }
  for (let day = 1; day <= last.getDate(); day++) {
    const date = new Date(year, month, day);
    days.push({ dateStr: toLocalYMD(date), day, inMonth: true });
  }
  while (days.length % 7 !== 0) {
    const date = new Date(year, month + 1, days.length - (offset + last.getDate()) + 1);
    days.push({ dateStr: toLocalYMD(date), day: date.getDate(), inMonth: false });
  }
  return days;
}

function statusBadgeStyle(status: string): string {
  const s = status.toLowerCase();
  if (s === 'confirmada') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  if (s === 'pendiente') return 'bg-amber-400/15 text-amber-300 border-amber-400/30';
  if (s === 'cancelada') return 'bg-red-500/15 text-red-300 border-red-500/30 line-through';
  return 'bg-zinc-800 text-zinc-300 border-zinc-700';
}

export function AgendaTab({
  appointments,
  onNewAppt,
  onEditAppt,
  onDeleteAppt,
  onQuickStatus,
  onImportComplete,
}: AgendaTabProps) {
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmada' | 'pendiente' | 'cancelada' | 'bot'>('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [rangeMode, setRangeMode] = useState<'today' | '3' | '7' | 'month' | 'year' | 'all'>('today');
  const [icsUrl, setIcsUrl] = useState('');
  const [icsBusy, setIcsBusy] = useState(false);
  const [externalIcsUrl, setExternalIcsUrl] = useState('');
  const [externalIcsTitle, setExternalIcsTitle] = useState('');
  const [calendarFeeds, setCalendarFeeds] = useState<CalendarFeed[]>([]);

  const refreshFeeds = async () => {
    try { setCalendarFeeds(await apiFetch<CalendarFeed[]>('/api/admin/calendar/feeds', {}, true)); } catch { /* se vuelve a cargar al sincronizar */ }
  };

  useEffect(() => {
    void refreshFeeds();
    const timer = window.setInterval(() => { void onImportComplete(); void refreshFeeds(); }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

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

  const handleIcsLink = async () => {
    setIcsBusy(true);
    try {
      const result = await apiFetch<{ url: string }>('/api/admin/calendar/ics-link', {}, true);
      setIcsUrl(result.url);
      await navigator.clipboard.writeText(result.url);
      window.alert('Enlace ICS copiado. Puedes suscribirlo en tu calendario; se actualizará al refrescarlo.');
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo generar el enlace ICS.'); }
    finally { setIcsBusy(false); }
  };

  const importIcs = async (file?: File) => {
    if (!file) return;
    setIcsBusy(true);
    try {
      const form = new FormData(); form.append('file', file);
      const result = await apiFetch<{ imported: number }>('/api/admin/calendar/import', { method: 'POST', body: form }, true);
      await onImportComplete();
      window.alert(`Se importaron o actualizaron ${result.imported} eventos como bloqueos personales.`);
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo importar el archivo ICS.'); }
    finally { setIcsBusy(false); }
  };

  const subscribeIcs = async () => {
    if (!externalIcsUrl.trim()) return;
    setIcsBusy(true);
    try {
      const result = await apiFetch<CalendarFeed & { imported: number }>('/api/admin/calendar/feeds', {
        method: 'POST', body: JSON.stringify({ url: externalIcsUrl.trim(), title: externalIcsTitle.trim() || 'Calendario suscrito' }),
      }, true);
      setExternalIcsUrl(''); setExternalIcsTitle('');
      await refreshFeeds(); await onImportComplete();
      window.alert(`Calendario suscrito y sincronizado: ${result.imported} eventos.`);
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo suscribir el calendario ICS.'); }
    finally { setIcsBusy(false); }
  };

  const syncFeed = async (feed: CalendarFeed) => {
    setIcsBusy(true);
    try {
      await apiFetch(`/api/admin/calendar/feeds/${feed.id}/sync`, { method: 'POST' }, true);
      await refreshFeeds(); await onImportComplete();
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo sincronizar el calendario.'); await refreshFeeds(); }
    finally { setIcsBusy(false); }
  };

  const deleteFeed = async (feed: CalendarFeed) => {
    if (!confirm(`¿Quitar “${feed.title}” y sus eventos de la agenda?`)) return;
    setIcsBusy(true);
    try {
      await apiFetch(`/api/admin/calendar/feeds/${feed.id}`, { method: 'DELETE' }, true);
      await refreshFeeds(); await onImportComplete();
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo quitar el calendario.'); }
    finally { setIcsBusy(false); }
  };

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

  const handleRangeChange = (value: typeof rangeMode) => {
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

  const renderCard = (a: Appointment) => (
    <div
      key={a.id}
      className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-3 transition hover:border-zinc-700 sm:p-4"
    >
      <div className="space-y-2">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <span className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 [overflow-wrap:anywhere]">
              <Clock className="h-3 w-3" /> {a.date} • {a.time}
            </span>
            {a.created_by === 'bot' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                <Sparkles className="h-2.5 w-2.5" /> Bot IA
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEditAppt(a)}
              title="Editar cita"
              aria-label={`Editar cita ${a.title}`}
              className="min-h-9 min-w-9 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-amber-300"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteAppt(a.id)}
              title="Eliminar cita"
              aria-label={`Eliminar cita ${a.title}`}
              className="min-h-9 min-w-9 rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <h3 className="min-w-0 break-words text-sm font-bold leading-snug text-white [overflow-wrap:anywhere]">{a.title} {a.is_personal && <span className="ml-1 inline-block rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] text-violet-300">Personal</span>}</h3>
        <p className="text-[11px] text-zinc-500">Duración: {a.duration_minutes >= 60 ? `${Math.floor(a.duration_minutes / 60)} h${a.duration_minutes % 60 ? ` ${a.duration_minutes % 60} min` : ''}` : `${a.duration_minutes} min`}</p>

        <div className="min-w-0 space-y-1 text-xs text-zinc-400 [&_p]:min-w-0 [&_p]:break-words [&_p]:[overflow-wrap:anywhere]">
          {a.client_name && (
            <p className="flex flex-wrap items-center gap-1.5">
              <span className="min-w-0 break-words text-zinc-200 [overflow-wrap:anywhere]">{a.client_name}</span>
              {a.phone && (
              <span className="inline-flex min-w-0 items-center gap-1 break-words text-zinc-500 [overflow-wrap:anywhere]">
                  <Phone className="h-3 w-3" /> {a.phone}
                </span>
              )}
            </p>
          )}
          {a.package_name && <p>Paquete: <span className="text-zinc-200">{a.package_name}</span></p>}
          {a.assigned_to && <p>Responsable: <span className="text-zinc-200">{a.assigned_to}</span></p>}
          {a.location && (
            <p className="inline-flex items-start gap-1">
              <MapPin className="h-3 w-3 text-zinc-500" /> {a.location}
            </p>
          )}
          {a.notes && <p className="italic text-zinc-400">"{a.notes}"</p>}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2.5">
        <span className="text-[11px] text-zinc-500">Estado:</span>
        <select
          value={a.status}
          onChange={(e) => onQuickStatus(a.id, e.target.value)}
          className={`max-w-full rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase focus:outline-none ${statusBadgeStyle(a.status)}`}
        >
          <option value="confirmada" className="bg-zinc-900 text-emerald-300">Confirmada</option>
          <option value="pendiente" className="bg-zinc-900 text-amber-300">Pendiente</option>
          <option value="cancelada" className="bg-zinc-900 text-red-300">Cancelada</option>
        </select>
      </div>
    </div>
  );

  const renderGroup = (title: string, items: Appointment[], accent = 'text-zinc-300') => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <h3 className={`text-xs font-bold uppercase tracking-wider ${accent}`}>{title}</h3>
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
            {items.length}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {items.map(renderCard)}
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
          <p className="text-[11px] text-zinc-400">Próximas sesiones</p>
          <p className="mt-1 text-xl font-bold text-white">{stats.upcoming}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-3.5">
          <p className="text-[11px] text-zinc-400">Confirmadas</p>
          <p className="mt-1 text-xl font-bold text-emerald-400">{stats.confirmed}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-3.5">
          <p className="text-[11px] text-zinc-400">Pendientes</p>
          <p className="mt-1 text-xl font-bold text-amber-400">{stats.pending}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-3.5">
          <p className="text-[11px] text-zinc-400">Agendadas por IA</p>
          <p className="mt-1 text-xl font-bold text-sky-400">{stats.byBot}</p>
        </div>
      </div>

      {/* Toolbar: Search + Status Filters + View Switcher + New */}
      <div className="grid min-w-0 gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-3 sm:p-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-center">
          <div className="relative w-full min-w-0">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar sesión por cliente, título, lugar o fecha..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pr-8 pl-9 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-[minmax(8rem,1fr)_auto_auto] xl:justify-end">
            <select aria-label="Rango de agenda" value={rangeMode} onChange={(e) => handleRangeChange(e.target.value as typeof rangeMode)} className="min-h-10 w-full min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200 md:max-w-none lg:min-w-36 lg:max-w-40">
              <option value="today">Hoy</option><option value="3">3 días</option><option value="7">7 días</option><option value="month">Mes</option><option value="year">Este año</option><option value="all">Todo (todos los años)</option>
            </select>
            <div className="grid min-w-0 grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-950 p-1 text-xs md:flex md:w-auto">
              <button
                type="button"
                onClick={() => setView('list')}
                className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 font-medium transition md:flex-none md:px-3 ${
                  view === 'list' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <List className="h-3.5 w-3.5" /> Lista
              </button>
              <button
                type="button"
                onClick={() => setView('calendar')}
                className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 font-medium transition md:flex-none md:px-3 ${
                  view === 'calendar' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <CalendarIcon className="h-3.5 w-3.5" /> Calendario
              </button>
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-2 md:flex md:w-auto">
            <button
              type="button"
              onClick={() => onNewAppt()}
              className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-400 px-2 py-2 text-center text-xs font-semibold leading-tight text-zinc-950 hover:bg-amber-300 md:flex-initial md:gap-2 md:px-3 md:text-sm"
            >
              <Plus className="h-4 w-4 shrink-0" /> Nueva Cita
            </button>
            <button type="button" onClick={() => onNewAppt(undefined, true)} className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1 whitespace-normal break-words rounded-xl border border-zinc-700 px-2 py-2 text-center text-[11px] font-medium leading-tight text-zinc-200 hover:bg-zinc-800 md:flex-initial md:whitespace-nowrap md:px-3 md:text-xs">Bloqueo personal</button>
            </div>
          </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { id: 'all', label: `Todas (${appointments.length})` },
            { id: 'confirmada', label: 'Confirmadas' },
            { id: 'pendiente', label: 'Pendientes' },
            { id: 'cancelada', label: 'Canceladas' },
            { id: 'bot', label: 'Por Bot IA' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id as typeof statusFilter)}
              className={`rounded-lg px-3 py-1 font-medium transition ${
                statusFilter === f.id
                  ? 'bg-amber-400 text-zinc-950'
                  : 'bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {f.label}
            </button>
          ))}
          <select aria-label="Filtrar por empleado" value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="min-h-8 max-w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200">
            <option value="all">Todos los empleados</option>
            <option value="">Sin asignar</option>
            {employees.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
      </div>

      {/* View: List */}
      {view === 'list' && (
        !hasVisibleItems ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 py-14 text-center text-sm text-zinc-500">
            {rangeMode === 'today' ? 'No hay eventos para hoy.' : appointments.length === 0 ? 'No hay sesiones agendadas todavía.' : 'No hay eventos en este rango o filtro.'}
          </div>
        ) : (
          <div className="space-y-6">
            {renderGroup('Hoy', grouped.today, 'text-amber-400')}
            {renderGroup('Próximas sesiones', grouped.upcoming, 'text-emerald-400')}
            {renderGroup('Sesiones anteriores', grouped.past, 'text-zinc-500')}
          </div>
        )
      )}

      {/* View: Monthly Calendar */}
      {view === 'calendar' && (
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
                className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                Hoy
              </button>}
              {rangeMode !== 'all' && <button
                type="button"
                onClick={() => shiftCalendarRange(-1)}
                className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:bg-zinc-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>}
              {rangeMode !== 'all' && <button
                type="button"
                onClick={() => shiftCalendarRange(1)}
                className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:bg-zinc-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>}
            </div>
          </div>

          {rangeMode === 'today' || rangeMode === '3' || rangeMode === '7' ? <div className={`grid gap-3 p-3 sm:p-4 ${rangeMode === 'today' ? 'grid-cols-1' : rangeMode === '3' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-3 xl:grid-cols-7'}`}>
            {calendarRangeDates.map((date) => {
              const dayEvents = apptsByDate.get(date) ?? [];
              const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
              return <section key={date} className={`min-w-0 rounded-xl border p-2.5 ${selectedDate === date ? 'border-amber-400/50 bg-amber-400/[0.04]' : 'border-zinc-800 bg-zinc-950/40'}`}>
                <button type="button" onClick={() => setSelectedDate(date)} className="mb-2 flex w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 text-left">
                  <span className={`min-w-0 flex-1 break-words text-sm font-semibold capitalize leading-snug [overflow-wrap:anywhere] ${selectedDate === date ? 'text-amber-300' : 'text-zinc-100'}`}>{dateLabel}</span>
                  <span className="shrink-0 text-[11px] text-zinc-500">{dayEvents.length} {dayEvents.length === 1 ? 'evento' : 'eventos'}</span>
                </button>
                <div className="min-w-0 space-y-1.5">
                  {dayEvents.length ? dayEvents.map((appointment) => <div key={appointment.id} className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-1 rounded-lg border border-zinc-800/80 bg-zinc-950/70 ${rangeMode === '3' || rangeMode === '7' ? 'p-1.5' : 'p-2'}`}>
                    <button type="button" onClick={() => onEditAppt(appointment)} className="min-w-0 rounded-md text-left hover:bg-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400">
                      <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"><span className={`font-semibold tabular-nums text-amber-300 ${rangeMode === '7' ? 'text-xs' : 'text-sm'}`}>{appointment.time}</span><span className="text-[10px] text-zinc-500">{appointment.duration_minutes}m</span></span>
                      <span className={`mt-1 block h-0.5 w-full rounded-full ${appointment.is_personal ? 'bg-violet-400' : appointment.status === 'cancelada' ? 'bg-red-400' : appointment.status === 'pendiente' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                      <span className={`mt-1 line-clamp-2 block min-w-0 break-words font-medium leading-snug text-zinc-100 [overflow-wrap:anywhere] ${rangeMode === '7' ? 'text-xs' : 'text-sm'}`}>{appointment.title}</span>
                      <span className={`mt-0.5 line-clamp-2 block min-w-0 break-words leading-snug text-zinc-400 [overflow-wrap:anywhere] ${rangeMode === '7' ? 'text-[10px]' : 'text-xs'}`}>{appointment.is_personal ? 'Personal' : appointment.client_name}{appointment.assigned_to ? ` · ${appointment.assigned_to}` : ''}{appointment.package_name ? ` · ${appointment.package_name}` : ''}</span>
                      {appointment.notes && <span className={`mt-0.5 block min-w-0 break-words text-[10px] leading-snug text-zinc-500 [overflow-wrap:anywhere] ${rangeMode === '7' ? 'line-clamp-1' : 'line-clamp-2'}`} title={appointment.notes}>{appointment.notes}</span>}
                    </button>
                    <button type="button" onClick={() => onDeleteAppt(appointment.id)} title="Eliminar cita" aria-label={`Eliminar ${appointment.title}`} className="min-h-9 min-w-9 rounded-md p-1.5 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-amber-400"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>) : <p className="rounded-lg border border-dashed border-zinc-800 px-2 py-3 text-center text-xs text-zinc-500">Sin eventos</p>}
                </div>
              </section>;
            })}
          </div> : rangeMode === 'year' ? <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 lg:grid-cols-4">
            {yearMonths.map(({ month, days }) => <section key={month} className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-950/50 p-2">
              <h4 className="mb-2 text-center text-xs font-semibold text-zinc-200">{MONTH_NAMES[month]}</h4>
              <div className="grid grid-cols-7 text-center text-[9px] font-medium text-zinc-500">{WEEKDAYS.map((day) => <span key={day}>{day.slice(0, 1)}</span>)}</div>
              <div className="mt-1 grid grid-cols-7 gap-y-0.5">
                {days.map((cell) => {
                  const eventCount = apptsByDate.get(cell.dateStr)?.length || 0;
                  return <button key={cell.dateStr} type="button" disabled={!cell.inMonth} onClick={() => setSelectedDate(cell.dateStr)} title={eventCount ? `${eventCount} evento(s)` : cell.dateStr} className={`relative aspect-square rounded text-[9px] ${!cell.inMonth ? 'text-transparent' : cell.dateStr === selectedDate ? 'bg-amber-400 font-bold text-zinc-950' : 'text-zinc-300 hover:bg-zinc-800'}`}>
                    {cell.day}{eventCount > 0 && cell.dateStr !== todayStr && <span className="absolute right-0 bottom-0 left-0 mx-auto h-1 w-1 rounded-full bg-emerald-400" />}
                  </button>;
                })}
              </div>
            </section>)}
          </div> : rangeMode === 'all' ? <div className="divide-y divide-zinc-800">
            {allDateGroups.map(([date, dayEvents]) => <section key={date} className="grid gap-2 p-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4 sm:p-4">
              <h4 className="text-sm font-semibold capitalize text-zinc-200">{new Date(`${date}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h4>
              <div className="min-w-0 space-y-1.5">{dayEvents.map((appointment) => <div key={appointment.id} className="flex min-w-0 items-center gap-1 rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2 py-2"><button type="button" onClick={() => onEditAppt(appointment)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><span className="w-12 shrink-0 text-sm font-semibold tabular-nums text-amber-300">{appointment.time}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm text-zinc-100">{appointment.title} <span className="text-xs text-zinc-400">{appointment.is_personal ? '· Personal' : `· ${appointment.client_name}`}{appointment.assigned_to ? ` · ${appointment.assigned_to}` : ''}</span></span>{appointment.notes && <span className="block truncate text-[11px] text-zinc-500" title={appointment.notes}>{appointment.notes}</span>}</span><span className="shrink-0 text-[11px] text-zinc-500">{appointment.duration_minutes}m</span></button><button type="button" onClick={() => onDeleteAppt(appointment.id)} title="Eliminar cita" aria-label={`Eliminar ${appointment.title}`} className="shrink-0 rounded-md p-1.5 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div>
            </section>)}
            {!allDateGroups.length && <p className="p-8 text-center text-sm text-zinc-500">No hay eventos con este filtro.</p>}
          </div> : <>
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
          </>}
        </div>
      )}

      {view === 'calendar' && ['month', 'year'].includes(rangeMode) && <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-white">{new Date(`${selectedDate}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
            <p className="mt-0.5 text-xs text-zinc-400">{selectedDayAppts.length} {selectedDayAppts.length === 1 ? 'evento' : 'eventos'}</p>
          </div>
          <div className="flex w-full min-w-0 flex-wrap gap-2 sm:w-auto">
            <button type="button" onClick={() => onNewAppt(selectedDate, true)} className="min-h-10 min-w-0 flex-1 whitespace-normal rounded-lg border border-zinc-700 px-3 py-2 text-center text-xs leading-tight text-zinc-200 hover:bg-zinc-800 sm:flex-initial">Bloqueo personal</button>
            <button type="button" onClick={() => onNewAppt(selectedDate)} className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 whitespace-normal rounded-lg bg-amber-400 px-3 py-2 text-center text-xs font-semibold leading-tight text-zinc-950 sm:flex-initial"><Plus className="h-3.5 w-3.5 shrink-0" /> Nueva cita</button>
          </div>
        </header>
        {selectedDayAppts.length ? <div className="divide-y divide-zinc-800">
          {selectedDayAppts.map((appointment) => <div key={appointment.id} className="flex items-start gap-1 px-2 py-2 hover:bg-zinc-800/50">
            <button type="button" onClick={() => onEditAppt(appointment)} className="flex min-w-0 flex-1 items-start gap-3 px-2 py-1 text-left">
              <span className="w-14 shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-amber-300">{appointment.time}</span>
              <span className={`mt-1 h-10 w-1 shrink-0 rounded-full ${appointment.is_personal ? 'bg-violet-400' : appointment.status === 'cancelada' ? 'bg-red-400' : appointment.status === 'pendiente' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
              <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold leading-snug text-zinc-100 [overflow-wrap:anywhere]">{appointment.title}</span><span className="mt-0.5 block break-words text-xs leading-snug text-zinc-400 [overflow-wrap:anywhere]">{appointment.is_personal ? 'Personal' : appointment.client_name}{appointment.assigned_to ? ` · ${appointment.assigned_to}` : ''}{appointment.location ? ` · ${appointment.location}` : ''}</span><span className="mt-0.5 block break-words text-[11px] text-zinc-500 [overflow-wrap:anywhere]">{appointment.duration_minutes} min{appointment.package_name ? ` · ${appointment.package_name}` : ''}</span>{appointment.notes && <span className="mt-1 block whitespace-pre-wrap break-words text-xs text-zinc-400 [overflow-wrap:anywhere]">{appointment.notes}</span>}</span>
              <Pencil className="mt-1 h-4 w-4 shrink-0 text-zinc-500" />
            </button><button type="button" onClick={() => onDeleteAppt(appointment.id)} title="Eliminar cita" aria-label={`Eliminar ${appointment.title}`} className="mt-1 rounded-md p-2 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 className="h-4 w-4" /></button>
          </div>)}
        </div> : <p className="px-4 py-8 text-center text-sm text-zinc-500">No hay eventos para este día con el filtro seleccionado.</p>}
      </section>}

      <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Sincronización de calendarios</h3>
          <p className="mt-1 text-xs text-zinc-400">Suscribe un enlace HTTPS .ics para actualizar sus bloqueos automáticamente cada 15 minutos; también puedes sincronizar ahora.</p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
          <input type="url" value={externalIcsUrl} onChange={(e) => setExternalIcsUrl(e.target.value)} placeholder="https://.../calendar.ics" className="min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-500" />
          <input type="text" value={externalIcsTitle} onChange={(e) => setExternalIcsTitle(e.target.value)} placeholder="Nombre (opcional)" className="min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-500" />
          <button type="button" disabled={icsBusy || !externalIcsUrl.trim()} onClick={() => void subscribeIcs()} className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">Suscribir enlace</button>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-zinc-200 hover:bg-zinc-800"><Upload className="h-3.5 w-3.5" /> Importar archivo .ics<input type="file" accept=".ics,text/calendar" className="sr-only" disabled={icsBusy} onChange={(e) => { void importIcs(e.target.files?.[0]); e.currentTarget.value = ''; }} /></label>
          <button type="button" disabled={icsBusy} onClick={() => void handleIcsLink()} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"><Link className="h-3.5 w-3.5" /> Copiar mi enlace ICS</button>
          {icsUrl && <a className="basis-full truncate text-[11px] text-sky-300 underline" href={icsUrl} target="_blank" rel="noreferrer">{icsUrl}</a>}
        </div>
        {calendarFeeds.length > 0 && <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
          {calendarFeeds.map((feed) => <div key={feed.id} className="flex min-w-0 flex-wrap items-center gap-2 p-3">
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-zinc-200">{feed.title}</p><p className="truncate text-[11px] text-zinc-500">{feed.last_error || `Última sincronización: ${feed.last_synced_at ? new Date(feed.last_synced_at).toLocaleString('es-CL') : 'pendiente'}`}</p></div>
            <button type="button" disabled={icsBusy} onClick={() => void syncFeed(feed)} title="Sincronizar ahora" className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"><RefreshCw className="h-4 w-4" /></button>
            <button type="button" disabled={icsBusy} onClick={() => void deleteFeed(feed)} title="Quitar calendario" className="rounded-lg p-2 text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"><Trash className="h-4 w-4" /></button>
          </div>)}
        </div>}
      </section>
    </div>
  );
}
