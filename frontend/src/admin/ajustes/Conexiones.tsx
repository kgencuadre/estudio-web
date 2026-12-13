import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';
import type { Tab } from '../comun';

interface Conexion { id: string; label: string; state: 'connected' | 'missing' | 'error'; detail: string }

const ESTADOS = {
  connected: { label: 'Conectado', color: 'text-emerald-300' },
  missing: { label: 'Falta', color: 'text-amber-300' },
  error: { label: 'Error', color: 'text-rose-300' },
};
// Módulo donde se configura cada conexión; las demás se resuelven en esta misma página.
const DONDE: Partial<Record<string, Tab>> = { email: 'emails', drive: 'galleries', ai: 'ai' };
const BOTON = 'min-h-11 shrink-0 rounded-xl border border-zinc-700 px-4 text-sm font-semibold text-white disabled:opacity-50';

export function Conexiones({ onNavigate }: { onNavigate: (tab: Tab) => void }) {
  const [items, setItems] = useState<Conexion[]>([]);
  const [message, setMessage] = useState('Revisando conexiones…');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setItems(await apiFetch<Conexion[]>('/api/admin/connections', {}, true));
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo revisar las conexiones.');
    }
  };
  useEffect(() => { void load(); }, []);

  const backup = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/admin/system/backup', { method: 'POST' }, true);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo crear la copia.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="font-bold text-white">Conexiones</h2>
      {message && <p role="status" className="mt-2 text-sm text-amber-300">{message}</p>}
      <ul aria-label="Estado de las conexiones" className="mt-2 divide-y divide-zinc-800">
        {items.map((item) => {
          const tab = DONDE[item.id];
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-sm font-semibold text-white">{item.label}</p>
                <p className="break-words text-xs text-zinc-400">{item.detail}</p>
              </div>
              <span className={`text-sm font-semibold ${ESTADOS[item.state].color}`}>{ESTADOS[item.state].label}</span>
              {tab && <button type="button" aria-label={`Configurar ${item.label}`} onClick={() => onNavigate(tab)} className={BOTON}>Configurar</button>}
              {item.id === 'backup' && <button type="button" disabled={busy} onClick={backup} className={BOTON}>Respaldar ahora</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
