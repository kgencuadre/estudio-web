import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';
import { t } from '../../lib/terms';
import { LlamadasRegistro, type LlamarCliente } from './LlamadasRegistro';

export function LlamadasTab({ llamar }: { llamar: LlamarCliente }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [turnConfigured, setTurnConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiFetch<{ web_calls_enabled: boolean; turn_configured?: boolean }>('/api/admin/calls/config', {}, true)
      .then((data) => {
        setEnabled(data.web_calls_enabled);
        setTurnConfigured(Boolean(data.turn_configured));
      })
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
    <div className="max-w-3xl">
    <section className="mb-5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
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
      {turnConfigured === false && (
        <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
          {t('Sin servidor TURN: si la red {del|de la cliente} bloquea la llamada directa, el audio puede no conectar.')}
          Crea una clave TURN en Cloudflare (Realtime → TURN) y pon CLOUDFLARE_TURN_KEY_ID y CLOUDFLARE_TURN_API_TOKEN en el .env del servidor.
        </p>
      )}
    </section>
    <section className="mb-5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <LlamadasRegistro llamar={llamar} />
    </section>
    </div>
  );
}
