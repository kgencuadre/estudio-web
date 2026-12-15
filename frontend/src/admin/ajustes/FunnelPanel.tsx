import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../api';

interface FunnelStatus { installed: boolean; running: boolean; active: boolean; url: string | null }

const COPIED_MS = 2000;

/** Publica la web en internet con Tailscale Funnel y muestra la dirección para copiarla. */
export function FunnelPanel() {
  const [info, setInfo] = useState<FunnelStatus | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    apiFetch<FunnelStatus>('/api/admin/funnel', {}, true)
      .then(setInfo)
      .catch((error) => setMessage(error instanceof Error ? error.message : 'No se pudo leer el estado.'));
  }, []);

  useEffect(load, [load]);

  const change = async (action: 'enable' | 'disable') => {
    setBusy(true);
    setMessage(action === 'enable' ? 'Activando, puede tardar unos segundos…' : 'Apagando…');
    try {
      setInfo(await apiFetch<FunnelStatus>(`/api/admin/funnel/${action}`, { method: 'POST' }, true));
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo completar.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!info?.url) return;
    try {
      await navigator.clipboard.writeText(info.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setMessage('No se pudo copiar. Selecciona la dirección y cópiala a mano.');
    }
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="font-bold text-white">Dirección pública (Tailscale Funnel)</h2>
      <p className="mt-1 text-sm text-zinc-400">
        Publica esta web en internet con una dirección HTTPS fija, sin abrir puertos. Sirve para que tus visitantes entren y para los webhooks de WhatsApp e Instagram. Queda activa aunque reinicies la web o el equipo, hasta que la apagues aquí.
      </p>
      {info && !info.installed && (
        <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
          Tailscale no está instalado en este equipo. Instálalo desde tailscale.com/download (en Linux: <code>curl -fsSL https://tailscale.com/install.sh | sh</code>; en Termux no sirve ese comando: usa <code>bash instalar.sh</code> o el instalador de github.com/bropines/tailscale-termux-cli), inicia sesión y vuelve aquí.
        </p>
      )}
      {info?.installed && !info.running && (
        <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
          Tailscale está cerrado o no has entrado con tu cuenta. Ábrelo e inicia con tu cuenta (en Linux: <code>sudo tailscale up</code>).
        </p>
      )}
      {info?.active && info.url && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input readOnly value={info.url} aria-label="Dirección pública" onFocus={(event) => event.target.select()} className="min-h-11 min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white" />
          <button type="button" onClick={copy} className="min-h-11 rounded-xl border border-zinc-700 px-4 text-sm font-semibold text-white hover:bg-zinc-800">{copied ? 'Copiada' : 'Copiar'}</button>
        </div>
      )}
      {info?.active && <p className="mt-2 text-xs text-amber-200">Cualquiera con esta dirección ve tu web y la pantalla de acceso al panel. Usa una contraseña larga.</p>}
      <p role="status" className="mt-3 text-sm text-amber-300 empty:mt-0">{message}</p>
      <div className="mt-3 flex gap-2">
        {info?.active
          ? <button disabled={busy} onClick={() => change('disable')} className="min-h-11 rounded-xl border border-rose-500/50 px-4 py-2 text-sm font-semibold text-rose-200 disabled:opacity-50">Apagar</button>
          : <button disabled={busy || !info?.running} onClick={() => change('enable')} className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">Activar</button>}
        <button disabled={busy} onClick={load} className="min-h-11 rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Actualizar</button>
      </div>
    </section>
  );
}
