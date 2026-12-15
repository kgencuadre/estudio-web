import { useEffect, useState } from 'react';
import { Plus, Tag, Trash2, Users } from 'lucide-react';
import { apiFetch } from '../../api';

interface CouponItem {
  id: number;
  code: string;
  discount_type: 'porcentaje' | 'fijo';
  discount_value: number;
  expires_at: string;
  max_uses: number;
  uses_count: number;
  is_active: boolean;
}

interface ReferralItem {
  id: number;
  referrer_name: string;
  code: string;
  referred_name: string;
  referred_contact: string;
  created_at: string;
}

export function CuponesPanel() {
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [referrals, setReferrals] = useState<ReferralItem[]>([]);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'porcentaje' | 'fijo'>('porcentaje');
  const [discountValue, setDiscountValue] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([
      apiFetch<CouponItem[]>('/api/admin/coupons', {}, true),
      apiFetch<ReferralItem[]>('/api/admin/referrals', {}, true),
    ]).then(([c, r]) => {
      setCoupons(c);
      setReferrals(r);
    }).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!code.trim() || Number(discountValue) <= 0) {
      setError('Ingresa un código y un descuento mayor a cero.');
      return;
    }
    setBusy(true);
    try {
      const created = await apiFetch<CouponItem>('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          discount_type: discountType,
          discount_value: Number(discountValue),
          expires_at: expiresAt,
          max_uses: maxUses ? Number(maxUses) : 0,
        }),
      }, true);
      setCoupons((prev) => [created, ...prev]);
      setCode('');
      setDiscountValue('');
      setExpiresAt('');
      setMaxUses('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el cupón.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    await apiFetch(`/api/admin/coupons/${id}`, { method: 'DELETE' }, true);
    setCoupons((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="flex items-center gap-2 font-bold text-white">
        <Tag className="h-5 w-5 text-amber-400" aria-hidden="true" /> Cupones de descuento y referidos
      </h2>
      <p className="mt-1 text-sm text-zinc-400">Crea códigos promocionales y revisa quienes llegaron por recomendación.</p>

      <form onSubmit={create} className="mt-4 grid gap-2 sm:grid-cols-5">
        <input
          aria-label="Código de cupón"
          placeholder="Código (ej. PROMO15)"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
        />
        <select
          aria-label="Tipo de descuento"
          value={discountType}
          onChange={(e) => setDiscountType(e.target.value as 'porcentaje' | 'fijo')}
          className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
        >
          <option value="porcentaje">Porcentaje (%)</option>
          <option value="fijo">Monto fijo ($)</option>
        </select>
        <input
          type="number"
          min="1"
          aria-label="Valor del descuento"
          placeholder="Valor"
          value={discountValue}
          onChange={(e) => setDiscountValue(e.target.value)}
          className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
        />
        <input
          type="number"
          min="0"
          aria-label="Tope de usos"
          placeholder="Tope usos (0=∞)"
          value={maxUses}
          onChange={(e) => setMaxUses(e.target.value)}
          className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
        />
        <input
          type="date"
          aria-label="Fecha de vencimiento"
          value={expiresAt}
          onChange={(e) => setExpiresAt(e.target.value)}
          className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
        />
        <div className="sm:col-span-5">
          {error && <p role="alert" className="mb-2 text-xs text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> {busy ? 'Guardando…' : 'Crear cupón'}
          </button>
        </div>
      </form>

      {coupons.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-zinc-800 pt-4">
          {coupons.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-white">
                  {c.code} · {c.discount_type === 'porcentaje' ? `${c.discount_value}%` : `$${Math.round(c.discount_value).toLocaleString('es-CL')}`}
                </p>
                <p className="text-xs text-zinc-400">
                  Usos: {c.uses_count}{c.max_uses > 0 ? ` / ${c.max_uses}` : ''}
                  {c.expires_at ? ` · Vence: ${c.expires_at}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void remove(c.id)}
                aria-label={`Eliminar cupón ${c.code}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-red-300 hover:bg-red-500/10"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {referrals.length > 0 && (
        <div className="mt-4 border-t border-zinc-800 pt-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Users className="h-4 w-4 text-amber-400" aria-hidden="true" /> Referidos recientes
          </h3>
          <ul className="mt-2 space-y-1.5 text-xs text-zinc-300">
            {referrals.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
                <span>{r.referred_name || r.referred_contact}</span>
                <span className="text-zinc-400">Refirió: {r.referrer_name} ({r.code})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
