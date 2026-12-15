import { useCallback, useEffect, useState } from 'react';
import { Phone, PhoneIncoming, PhoneOutgoing, Trash2 } from 'lucide-react';
import { apiFetch, getAdminToken } from '../../api';
import { t } from '../../lib/terms';
import { formatDuration } from '../../components/chat/useWebCall';

interface CallLogEntry {
  id: number;
  call_id: string;
  caller_name: string;
  phone: string;
  started_at: string | null;
  outcome: string;
  answered_by: string;
  duration_seconds: number;
  has_recording: boolean;
  direction: string;
  visitor_online: boolean;
}

export interface LlamarCliente {
  ocupado: boolean;
  llamar: (logId: number, nombre: string, telefono: string) => Promise<void>;
}

const REFRESH_MS = 15000;

const OUTCOME_LABEL: Record<string, string> = {
  contestada: 'Contestada',
  rechazada: 'Rechazada',
  perdida: 'Perdida',
  sonando: 'Sonando',
};

function formatStart(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' });
}

function Player({ entry }: { entry: CallLogEntry }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/admin/calls/${entry.id}/recording`, {
        headers: { Authorization: `Bearer ${getAdminToken() ?? ''}` },
      });
      if (!response.ok) throw new Error('No se pudo cargar la grabación.');
      setUrl(URL.createObjectURL(await response.blob()));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la grabación.');
    } finally {
      setLoading(false);
    }
  };

  if (url) return <audio controls autoPlay src={url} aria-label={`Grabación de ${entry.caller_name}`} className="mt-2 h-10 w-full" />;
  return (
    <div className="mt-2">
      <button type="button" onClick={() => void load()} disabled={loading} className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-700 disabled:opacity-50">
        {loading ? 'Cargando…' : '▶ Escuchar'}
      </button>
      {error && <span role="status" className="ml-2 text-sm text-amber-300">{error}</span>}
    </div>
  );
}

export function LlamadasRegistro({ llamar }: { llamar: LlamarCliente }) {
  const [calls, setCalls] = useState<CallLogEntry[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    apiFetch<{ calls: CallLogEntry[] }>('/api/admin/calls/log', {}, true)
      .then((data) => setCalls(data.calls))
      .catch(() => setError('No se pudo cargar el registro de llamadas.'));
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [load]);

  const remove = async (entry: CallLogEntry) => {
    if (!window.confirm(`¿Borrar el registro de ${entry.caller_name}${entry.has_recording ? ' y su grabación' : ''}? No se puede deshacer.`)) return;
    try {
      await apiFetch(`/api/admin/calls/${entry.id}`, { method: 'DELETE' }, true);
      setCalls((current) => (current ?? []).filter((item) => item.id !== entry.id));
    } catch {
      setError('No se pudo borrar la llamada.');
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-white">Registro de llamadas</h3>
        <button type="button" onClick={load} className="min-h-11 px-2 text-sm text-zinc-400 hover:text-white">Actualizar</button>
      </div>
      <p className="text-xs text-zinc-400">{t('Aparece «Llamar» solo si {el|la cliente} sigue en la web: le saldrá una solicitud para aceptar o rechazar. Las llamadas contestadas se graban en tu navegador y se guardan aquí. El visitante ve el aviso de que puede ser grabada.')}</p>
      {error && <p role="status" className="mt-2 text-sm text-amber-300">{error}</p>}
      {calls !== null && calls.length === 0 && <p className="mt-3 text-sm text-zinc-400">Todavía no hay llamadas.</p>}
      <ul className="mt-3 space-y-2">
        {(calls ?? []).map((entry) => (
          <li key={entry.id} className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-sm font-medium text-white">
                  {entry.direction === 'saliente'
                    ? <PhoneOutgoing aria-label="Saliente" className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                    : <PhoneIncoming aria-label="Entrante" className="h-3.5 w-3.5 shrink-0 text-emerald-300" />}
                  {entry.caller_name}{entry.phone ? ` · ${entry.phone}` : ''}</p>
                <p className="text-xs text-zinc-400">
                  {formatStart(entry.started_at)} · {OUTCOME_LABEL[entry.outcome] ?? entry.outcome}
                  {entry.outcome === 'contestada' && ` · ${formatDuration(entry.duration_seconds)}`}
                  {entry.answered_by && ` · ${entry.answered_by}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
              {entry.visitor_online && (
                <button
                  type="button"
                  disabled={llamar.ocupado}
                  onClick={() => void llamar.llamar(entry.id, entry.caller_name, entry.phone)}
                  aria-label={`Llamar a ${entry.caller_name}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Phone aria-hidden="true" className="h-4 w-4" />
                  Llamar
                </button>
              )}
              <button type="button" onClick={() => void remove(entry)} aria-label={`Borrar la llamada de ${entry.caller_name}`} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-rose-300">
                <Trash2 aria-hidden="true" className="h-4 w-4" />
              </button>
              </div>
            </div>
            {entry.has_recording
              ? <Player entry={entry} />
              : entry.outcome === 'contestada' && <p className="mt-2 text-xs text-zinc-500">Sin grabación guardada.</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
