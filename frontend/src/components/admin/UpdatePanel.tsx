import { t } from '../../lib/terms';
import { useState } from 'react';
import { apiFetch } from '../../api';

interface VersionInfo { version: string; pendientes: number; cambios: string[] }

const POLL_MS = 3000;
const POLL_TRIES = 40;

export function UpdatePanel() {
  const [info, setInfo] = useState<VersionInfo | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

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

  const check = () => run(async () => {
    setMessage('Buscando…');
    const found = await apiFetch<VersionInfo>('/api/admin/system/version', {}, true);
    setInfo(found);
    setMessage(found.pendientes ? `Hay ${found.pendientes} cambio(s) nuevo(s).` : 'La web está al día.');
  });

  const waitForRestart = async () => {
    for (let attempt = 0; attempt < POLL_TRIES; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      const alive = await fetch('/openapi.json').then((r) => r.ok).catch(() => false);
      if (alive) { window.location.reload(); return; }
    }
    setMessage('La web no ha vuelto a responder. Revisa el equipo donde está instalada.');
  };

  const update = () => run(async () => {
    setMessage('Actualizando, no cierres esta página…');
    const result = await apiFetch<{ actualizado: boolean }>('/api/admin/system/update', { method: 'POST' }, true);
    if (!result.actualizado) { setMessage('La web está al día.'); return; }
    setMessage('Actualizada. Reiniciando…');
    await waitForRestart();
  });

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="font-bold text-white">Actualizaciones</h2>
      <p className="mt-1 text-sm text-zinc-400">
        {t('Descarga la última versión desde GitHub. No cambia tus claves, {clientes} ni fotos.')}
      </p>
      {info && <p className="mt-3 text-xs text-zinc-400">Versión instalada: {info.version}</p>}
      {info && info.cambios.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-sm text-zinc-300">
          {info.cambios.map((change, index) => <li key={index}>{change}</li>)}
        </ul>
      )}
      <p role="status" className="mt-3 text-sm text-amber-300 empty:mt-0">{message}</p>
      <div className="mt-3 flex gap-2">
        <button disabled={busy} onClick={check} className="min-h-11 rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Buscar actualización</button>
        {!!info?.pendientes && (
          <button disabled={busy} onClick={update} className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">Actualizar ahora</button>
        )}
      </div>
    </section>
  );
}
