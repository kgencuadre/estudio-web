import { useCallback, useEffect, useState } from 'react';
import type { Client, Package } from '../../types';
import { apiFetch } from '../../api';
import { money } from '../inicio/pendientes';
import { t } from '../../lib/terms';
import { NuevoPedido } from './NuevoPedido';

export interface Pedido {
  id: number;
  client_id: number;
  client_name: string;
  status: 'cotizacion' | 'pedido' | 'entregado' | 'cancelado';
  items: { name: string; price: number; quantity: number }[];
  options?: { id: string; name: string; price: number }[];
  public_token?: string | null;
  total: number;
  balance: number;
  notes: string;
}

const ESTADOS = { cotizacion: 'Cotización', pedido: 'Pedido', entregado: 'Entregado', cancelado: 'Cancelado' } as const;
const PASOS: Record<Pedido['status'], [Pedido['status'], string][]> = {
  cotizacion: [['pedido', 'Confirmar pedido'], ['cancelado', 'Cancelar']],
  pedido: [['entregado', 'Marcar entregado'], ['cancelado', 'Cancelar']],
  entregado: [],
  cancelado: [],
};
const BOTON = 'min-h-11 rounded-lg px-4 text-sm font-semibold disabled:opacity-60';
const mensaje = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo completar');

export function PedidosTab({ clients, products, onChanged }: { clients: Client[]; products: Package[]; onChanged: () => Promise<unknown> }) {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setPedidos(await apiFetch<Pedido[]>('/api/admin/orders', {}, true));
    } catch (e) {
      setError(mensaje(e));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const changed = async () => { await Promise.all([load(), onChanged()]); };
  const pasar = async (id: number, status: Pedido['status']) => {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/admin/orders/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }, true);
      await changed();
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setBusy(false);
    }
  };

  const copyQuoteLink = async (orderId: number) => {
    try {
      const res = await apiFetch<{ url: string }>(`/api/admin/orders/${orderId}/share`, { method: 'POST' }, true);
      await navigator.clipboard?.writeText(`${window.location.origin}${res.url}`).catch(() => {});
      setCopiedId(orderId);
      window.setTimeout(() => setCopiedId((c) => (c === orderId ? null : c)), 1800);
    } catch (e) {
      setError(mensaje(e));
    }
  };

  return (
    <div className="space-y-4">
      <NuevoPedido clients={clients} products={products} onSaved={changed} />
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
      {!pedidos.length && <p className="text-sm text-zinc-400">Todavía no hay cotizaciones ni pedidos.</p>}
      <ul className="space-y-3">
        {pedidos.map((p) => (
          <li key={p.id} className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <p className="min-w-0 truncate font-semibold text-white">{p.client_name}</p>
              <span className="shrink-0 rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-200">{ESTADOS[p.status]}</span>
            </div>
            <ul className="text-zinc-300">
              {p.items.map((item, i) => <li key={i}>{item.quantity} × {item.name} · {money(item.price * item.quantity)}</li>)}
            </ul>
            {p.notes && <p className="text-xs text-zinc-400">{p.notes}</p>}
            <p className="text-zinc-300">Total <b className="text-white">{money(p.total)}</b></p>
            <p className="text-xs text-zinc-400">{t('Saldo {del|de la cliente}')}: {money(p.balance)}</p>
            <div className="flex flex-wrap gap-2">
              {p.status === 'cotizacion' && (
                <button
                  type="button"
                  onClick={() => void copyQuoteLink(p.id)}
                  className={`${BOTON} bg-zinc-800 text-zinc-100`}
                >
                  {copiedId === p.id ? 'Enlace copiado' : 'Copiar enlace'}
                </button>
              )}
              {PASOS[p.status].map(([status, nombre]) => (
                <button key={status} type="button" disabled={busy} onClick={() => pasar(p.id, status)}
                  className={`${BOTON} ${status === 'cancelado' ? 'bg-zinc-800 text-zinc-100' : 'bg-amber-400 text-zinc-950'}`}>{nombre}</button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
