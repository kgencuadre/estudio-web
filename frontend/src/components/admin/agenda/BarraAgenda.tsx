import { Calendar as CalendarIcon, List, Plus, Search, X } from 'lucide-react';
import type { AgendaTabProps, FiltroEstado, Rango, Vista } from './comun';
import { t } from '../../../lib/terms';

type Props = Pick<AgendaTabProps, 'appointments' | 'onNewAppt'> & {
  search: string;
  setSearch: (value: string) => void;
  view: Vista;
  setView: (view: Vista) => void;
  rangeMode: Rango;
  handleRangeChange: (value: Rango) => void;
  statusFilter: FiltroEstado;
  setStatusFilter: (value: FiltroEstado) => void;
  employeeFilter: string;
  setEmployeeFilter: (value: string) => void;
  employees: string[];
};

export function BarraAgenda({
  appointments, onNewAppt, search, setSearch, view, setView, rangeMode, handleRangeChange,
  statusFilter, setStatusFilter, employeeFilter, setEmployeeFilter, employees,
}: Props) {
  return (
    <div className="grid min-w-0 gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-3 sm:p-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-center">
        <div className="relative w-full min-w-0">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t('Buscar {cita}')}
            placeholder={t('Buscar {cita} por {cliente}, título, lugar o fecha...')}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pr-8 pl-9 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Borrar búsqueda"
              className="absolute top-1/2 right-0 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-[minmax(8rem,1fr)_auto_auto] xl:justify-end">
          <div className="flex min-w-0 gap-2 md:col-span-full">
            <div role="group" aria-label="Vista de agenda" className="grid min-w-0 flex-1 grid-cols-3 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
              {([['today', 'Día'], ['7', 'Semana'], ['month', 'Mes']] as const).map(([rango, nombre]) => (
                <button key={rango} type="button" aria-pressed={rangeMode === rango} onClick={() => { handleRangeChange(rango); setView('calendar'); }}
                  className={`min-h-11 min-w-0 rounded-lg px-1 text-sm font-medium ${rangeMode === rango ? 'bg-amber-400 text-zinc-950' : 'text-zinc-300 hover:bg-zinc-800'}`}>
                  {nombre}
                </button>
              ))}
            </div>
            <select aria-label="Rango de agenda" value={rangeMode} onChange={(e) => handleRangeChange(e.target.value as Rango)} className="min-h-11 w-28 shrink-0 rounded-xl border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-200">
              <option value="today">Hoy</option><option value="3">3 días</option><option value="7">7 días</option><option value="month">Mes</option><option value="year">Este año</option><option value="all">Todo (todos los años)</option>
            </select>
          </div>
          <div className="grid min-w-0 grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-950 p-1 text-xs md:flex md:w-auto">
            <button
              type="button"
              onClick={() => setView('list')}
              className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 font-medium transition md:flex-none md:px-3 ${
                view === 'list' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <List className="h-3.5 w-3.5" /> Lista
            </button>
            <button
              type="button"
              onClick={() => setView('calendar')}
              className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 font-medium transition md:flex-none md:px-3 ${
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
            className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-400 px-2 py-2 text-center text-xs font-semibold leading-tight text-zinc-950 hover:bg-amber-300 md:flex-initial md:gap-2 md:px-3 md:text-sm"
          >
            <Plus className="h-4 w-4 shrink-0" /> {t('{Nuevo|Nueva:cita} {Cita}')}
          </button>
          <button type="button" onClick={() => onNewAppt(undefined, true)} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-normal break-words rounded-xl border border-zinc-700 px-2 py-2 text-center text-xs font-medium leading-tight text-zinc-200 hover:bg-zinc-800 md:flex-initial md:whitespace-nowrap md:px-3 md:text-xs">Bloqueo personal</button>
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
            onClick={() => setStatusFilter(f.id as FiltroEstado)}
            className={`min-h-11 rounded-lg px-3 font-medium transition ${
              statusFilter === f.id
                ? 'bg-amber-400 text-zinc-950'
                : 'bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            {f.label}
          </button>
        ))}
        <select aria-label="Filtrar por empleado" value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="min-h-11 max-w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200">
          <option value="all">Todos los empleados</option>
          <option value="">Sin asignar</option>
          {employees.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
    </div>
  );
}
