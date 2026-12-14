import { useState, type FormEvent } from 'react';
import type { Client, Package } from '../../types';
import { apiFetch } from '../../api';
import { money } from '../inicio/pendientes';
import { t } from '../../lib/terms';

const CAMPO = 'min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white';

/** Cotización nueva: cliente, productos con su cantidad y una nota. */
export function NuevoPedido({ clients, products, onSaved }: { clients: Client[]; products: Package[]; onSaved: () => Promise<void> }) {
  const [clientId, setClientId] = useState('');
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const elegidos = products.filter((p) => cantidades[p.id] > 0);
  const total = elegidos.reduce((sum, p) => sum + p.price * cantidades[p.id], 0);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!elegidos.length) return setError('Pon la cantidad de al menos uno.');
    setBusy(true);
    setError('');
    try {
      const items = elegidos.map((p) => ({ package_id: p.id, quantity: cantidades[p.id] }));
      await apiFetch('/api/admin/orders', { method: 'POST', body: JSON.stringify({ client_id: Number(clientId), items, notes }) }, true);
      setClientId('');
      setCantidades({});
      setNotes('');
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-sm">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-amber-300">Nueva cotización</summary>
      <form onSubmit={save} className="space-y-3 pt-2">
        <label className="block text-xs text-zinc-400">{t('{Cliente}')}
          <select required value={clientId} onChange={(e) => setClientId(e.target.value)} className={CAMPO}>
            <option value="">{t('Elige {un|una cliente}')}</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <fieldset className="space-y-2">
          <legend className="text-xs text-zinc-400">{t('{Servicios}')}</legend>
          {products.map((p) => (
            <label key={p.id} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 text-white">{p.name}<span className="block text-xs text-zinc-400">{money(p.price)}</span></span>
              <input type="number" inputMode="numeric" min="0" max="10000" aria-label={`Cantidad de ${p.name}`} value={cantidades[p.id] || ''}
                placeholder="0" onChange={(e) => setCantidades({ ...cantidades, [p.id]: Math.max(0, Math.floor(Number(e.target.value))) })}
                className={`${CAMPO} !w-20 shrink-0 text-right`} />
            </label>
          ))}
        </fieldset>
        <label className="block text-xs text-zinc-400">Nota
          <input value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} className={CAMPO} />
        </label>
        {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
        <p className="text-zinc-300">Total <b className="text-white">{money(total)}</b></p>
        <button type="submit" disabled={busy} className="min-h-11 w-full rounded-lg bg-amber-400 px-4 text-sm font-semibold text-zinc-950 disabled:opacity-60">Guardar cotización</button>
      </form>
    </details>
  );
}
