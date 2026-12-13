import { t } from '../../../lib/terms';
import { Clock, MapPin, Pencil, Phone, Sparkles, Trash2 } from 'lucide-react';
import type { Appointment } from '../../../types';
import { statusBadgeStyle, type AgendaTabProps } from './comun';

type Props = Pick<AgendaTabProps, 'onEditAppt' | 'onDeleteAppt' | 'onQuickStatus'> & { a: Appointment };

export function TarjetaCita({ a, onEditAppt, onDeleteAppt, onQuickStatus }: Props) {
  return (
    <div
      className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-3 transition hover:border-zinc-700 sm:p-4"
    >
      <div className="space-y-2">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <span className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300 [overflow-wrap:anywhere]">
              <Clock className="h-3 w-3" /> {a.date} • {a.time}
            </span>
            {a.created_by === 'bot' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                <Sparkles className="h-2.5 w-2.5" /> Bot IA
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEditAppt(a)}
              title={t('Editar {cita}')}
              aria-label={`${t('Editar {cita}')} ${a.title}`}
              className="min-h-11 min-w-11 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-amber-300"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteAppt(a.id)}
              title={t('Eliminar {cita}')}
              aria-label={`${t('Eliminar {cita}')} ${a.title}`}
              className="min-h-11 min-w-11 rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <h3 className="min-w-0 break-words text-sm font-bold leading-snug text-white [overflow-wrap:anywhere]">{a.title} {a.is_personal && <span className="ml-1 inline-block rounded-full bg-violet-500/15 px-2 py-0.5 text-xs text-violet-300">Personal</span>}</h3>
        <p className="text-xs text-zinc-400">Duración: {a.duration_minutes >= 60 ? `${Math.floor(a.duration_minutes / 60)} h${a.duration_minutes % 60 ? ` ${a.duration_minutes % 60} min` : ''}` : `${a.duration_minutes} min`}</p>

        <div className="min-w-0 space-y-1 text-xs text-zinc-400 [&_p]:min-w-0 [&_p]:break-words [&_p]:[overflow-wrap:anywhere]">
          {a.client_name && (
            <p className="flex flex-wrap items-center gap-1.5">
              <span className="min-w-0 break-words text-zinc-200 [overflow-wrap:anywhere]">{a.client_name}</span>
              {a.phone && (
              <span className="inline-flex min-w-0 items-center gap-1 break-words text-zinc-400 [overflow-wrap:anywhere]">
                  <Phone className="h-3 w-3" /> {a.phone}
                </span>
              )}
            </p>
          )}
          {a.package_name && <p>Paquete: <span className="text-zinc-200">{a.package_name}</span></p>}
          {a.assigned_to && <p>Responsable: <span className="text-zinc-200">{a.assigned_to}</span></p>}
          {a.location && (
            <p className="inline-flex items-start gap-1">
              <MapPin className="h-3 w-3 text-zinc-400" /> {a.location}
            </p>
          )}
          {a.notes && <p className="italic text-zinc-400">"{a.notes}"</p>}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2.5">
        <span className="text-xs text-zinc-400">Estado:</span>
        <select
          aria-label={t('Estado de {el|la:cita} {cita}')}
          value={a.status}
          onChange={(e) => onQuickStatus(a.id, e.target.value)}
          className={`max-w-full rounded-lg border px-2.5 py-1 text-xs font-semibold uppercase focus-visible:ring-2 focus-visible:ring-amber-400 ${statusBadgeStyle(a.status)}`}
        >
          <option value="confirmada" className="bg-zinc-900 text-emerald-300">Confirmada</option>
          <option value="pendiente" className="bg-zinc-900 text-amber-300">Pendiente</option>
          <option value="cancelada" className="bg-zinc-900 text-red-300">Cancelada</option>
        </select>
      </div>
    </div>
  );
}
