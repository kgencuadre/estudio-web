import type { Appointment } from '../../../types';

export interface AgendaTabProps {
  appointments: Appointment[];
  onNewAppt: (presetDate?: string, personal?: boolean) => void;
  onEditAppt: (appt: Appointment) => void;
  onDeleteAppt: (id: number) => Promise<void>;
  onQuickStatus: (id: number, status: string) => Promise<void>;
  onImportComplete: () => Promise<void>;
}

export interface CalendarFeed {
  id: number;
  url: string;
  title: string;
  last_synced_at: string | null;
  last_error: string;
}

export const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
export const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function toLocalYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMonthDays(year: number, month: number) {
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

export function statusBadgeStyle(status: string): string {
  const s = status.toLowerCase();
  if (s === 'confirmada') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  if (s === 'pendiente') return 'bg-amber-400/15 text-amber-300 border-amber-400/30';
  if (s === 'cancelada') return 'bg-red-500/15 text-red-300 border-red-500/30 line-through';
  return 'bg-zinc-800 text-zinc-300 border-zinc-700';
}

export type Vista = 'list' | 'calendar';
export type Rango = 'today' | '3' | '7' | 'month' | 'year' | 'all';
export type FiltroEstado = 'all' | 'confirmada' | 'pendiente' | 'cancelada' | 'bot';
