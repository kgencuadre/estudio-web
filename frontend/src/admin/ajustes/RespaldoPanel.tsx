import { useEffect, useState } from 'react';
import { apiFetch, getAdminToken } from '../../api';

interface BackupItem {
  name: string;
  size_bytes: number;
  created_at: string;
}

interface BackupsResponse {
  backups: BackupItem[];
  schedule_hours: number;
  keep: number;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function RespaldoPanel() {
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [scheduleHours, setScheduleHours] = useState(24);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = async () => {
    try {
      const data = await apiFetch<BackupsResponse>('/api/admin/system/backups', {}, true);
      setBackups(data.backups);
      setScheduleHours(data.schedule_hours);
    } catch {
      // Silencioso al cargar por primera vez
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo completar.');
    } finally {
      setBusy(false);
    }
  };

  const createBackup = () => run(async () => {
    setMessage('Creando respaldo…');
    await apiFetch('/api/admin/system/backups', { method: 'POST' }, true);
    await load();
    setMessage('Respaldo creado.');
  });

  const changeSchedule = (hours: number) => run(async () => {
    setScheduleHours(hours);
    await apiFetch('/api/admin/system/backups/schedule', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schedule_hours: hours, keep: 7 }),
    }, true);
    setMessage(hours === 0 ? 'Respaldo automático apagado.' : `Respaldo automático cada ${hours} h.`);
  });

  const downloadBackup = (name: string) => run(async () => {
    const token = getAdminToken();
    const res = await fetch(`/api/admin/system/backups/${encodeURIComponent(name)}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('No se pudo descargar el respaldo.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  });

  const restoreByName = (name: string) => {
    if (!window.confirm(`¿Restaurar ${name}? Se reemplazarán la base actual y las fotos.`)) return;
    void run(async () => {
      setMessage('Restaurando respaldo…');
      const body = new FormData();
      body.append('name', name);
      await apiFetch('/api/admin/system/backups/restore', { method: 'POST', body }, true);
      setMessage('Respaldo restaurado. Recarga si deseas ver los datos actualizados.');
    });
  };

  const restoreFromFile = (file: File | undefined) => {
    if (!file) return;
    if (!window.confirm(`¿Restaurar desde ${file.name}? Se reemplazarán la base actual y las fotos.`)) return;
    void run(async () => {
      setMessage('Subiendo y restaurando…');
      const body = new FormData();
      body.append('file', file);
      await apiFetch('/api/admin/system/backups/restore', { method: 'POST', body }, true);
      setMessage('Respaldo restaurado.');
    });
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="font-bold text-white">Respaldo y restauración</h2>
      <p className="mt-1 text-sm text-zinc-400">
        Guarda una copia completa de la base de datos y las fotos para descargarla o restaurarla.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          disabled={busy}
          onClick={createBackup}
          className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50"
        >
          Crear respaldo ahora
        </button>

        <label className="flex min-h-11 items-center gap-2 text-sm text-zinc-300">
          <span>Automático:</span>
          <select
            aria-label="Frecuencia de respaldo automático"
            disabled={busy}
            value={scheduleHours}
            onChange={(e) => void changeSchedule(Number(e.target.value))}
            className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          >
            <option value={0}>Apagado</option>
            <option value={6}>Cada 6 horas</option>
            <option value={24}>Diario (24 h)</option>
            <option value={168}>Semanal</option>
          </select>
        </label>

        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-zinc-700 px-4 text-sm font-semibold text-white hover:bg-zinc-800">
          <span>Restaurar archivo ZIP</span>
          <input
            type="file"
            accept=".zip"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              restoreFromFile(file);
            }}
          />
        </label>
      </div>

      <p role="status" className="mt-3 text-sm text-amber-300 empty:mt-0">{message}</p>

      {backups.length > 0 && (
        <ul className="mt-4 space-y-2">
          {backups.map((b) => (
            <li
              key={b.name}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-white">{b.name}</p>
                <p className="text-xs text-zinc-400">
                  {new Date(b.created_at).toLocaleString()} · {formatSize(b.size_bytes)}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  disabled={busy}
                  onClick={() => void downloadBackup(b.name)}
                  className="min-h-11 rounded-xl border border-zinc-700 px-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  Descargar
                </button>
                <button
                  disabled={busy}
                  onClick={() => restoreByName(b.name)}
                  className="min-h-11 rounded-xl border border-zinc-700 px-3 text-sm font-semibold text-amber-300 hover:bg-zinc-800 disabled:opacity-50"
                >
                  Restaurar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
