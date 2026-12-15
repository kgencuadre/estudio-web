import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';
import { LlamadasRegistro } from './LlamadasRegistro';

export function LlamadasPanel() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiFetch<{ web_calls_enabled: boolean }>('/api/admin/calls/config', {}, true)
      .then((data) => setEnabled(data.web_calls_enabled))
      .catch(() => setMessage('No se pudo cargar el estado de las llamadas web.'));
  }, []);

  const toggle = async () => {
    if (enabled === null) return;
    setBusy(true);
    setMessage('');
    try {
      const saved = await apiFetch<{ web_calls_enabled: boolean }>('/api/admin/calls/config', {
        method: 'PUT',
        body: JSON.stringify({ web_calls_enabled: !enabled }),
      }, true);
      setEnabled(saved.web_calls_enabled);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo guardar el cambio.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="font-bold text-white">Llamadas desde la web</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Permite que los visitantes te llamen por voz desde el chat de la página principal hacia este panel.
          </p>
        </div>
        {enabled !== null && (
          <button
            type="button"
            disabled={busy}
            aria-pressed={enabled}
            onClick={() => void toggle()}
            className={`min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 ${
              enabled
                ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                : 'border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
            }`}
          >
            {busy ? 'Guardando…' : enabled ? 'Encendidas' : 'Apagadas'}
          </button>
        )}
      </div>
      {message && <p role="status" className="mt-2 text-sm text-amber-300">{message}</p>}
      <LlamadasRegistro />
    </section>
  );
}
