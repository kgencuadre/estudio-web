import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';
import { SiteHeader } from '../components/SiteHeader';
import { navLabels } from '../components/siteNav';
import { usePublicStudio } from '../components/usePublicStudio';
import { pageTitle } from '../components/pageTitle';
import { Button, buttonClass } from '../ui/Button';

interface QuoteOption {
  id: string;
  name: string;
  price: number;
}

interface QuoteData {
  id: number;
  token: string;
  status: 'cotizacion' | 'pedido' | 'entregado' | 'cancelado';
  business_name: string;
  currency: string;
  client_name: string;
  items: { name: string; price: number; quantity: number; is_extra?: boolean }[];
  options: QuoteOption[];
  base_total: number;
  total: number;
  discount_amount: number;
  coupon_code: string;
  notes: string;
  approved_at: string | null;
}

function formatMoney(currency: string, val: number): string {
  return `${currency || '$'}${Math.round(val || 0).toLocaleString('es-CL')}`;
}

export function QuotePage() {
  const { token = '' } = useParams<{ token: string }>();
  const studio = usePublicStudio();
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [couponCode, setCouponCode] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [couponMsg, setCouponMsg] = useState('');
  const [couponErr, setCouponErr] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [approveError, setApproveError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    apiFetch<QuoteData>(`/api/quotes/${encodeURIComponent(token)}`)
      .then((data) => { if (active) setQuote(data); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Cotización no disponible.'); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (quote && studio?.studio_name) {
      document.title = pageTitle(`Cotización #${quote.id}`, studio.studio_name);
    }
  }, [quote, studio?.studio_name]);

  const toggleOption = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const extrasSum = quote
    ? quote.options.filter((opt) => selected.includes(opt.id)).reduce((acc, opt) => acc + opt.price, 0)
    : 0;
  const subtotal = quote ? quote.base_total + extrasSum : 0;
  const liveTotal = quote ? (quote.status === 'cotizacion' ? Math.max(subtotal - discountAmount, 0) : quote.total) : 0;

  const applyCoupon = async () => {
    setCouponMsg('');
    setCouponErr('');
    if (!couponCode.trim()) return;
    try {
      const res = await apiFetch<{ code: string; discount_amount: number }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: couponCode.trim(), amount: subtotal }),
      });
      setDiscountAmount(res.discount_amount);
      setCouponCode(res.code);
      setCouponMsg(`Cupón ${res.code} aplicado (-${formatMoney(quote?.currency || '$', res.discount_amount)})`);
    } catch (err) {
      setDiscountAmount(0);
      setCouponErr(err instanceof Error ? err.message : 'Cupón no válido');
    }
  };

  const approve = async () => {
    if (!quote) return;
    setBusy(true);
    setApproveError('');
    try {
      const updated = await apiFetch<QuoteData>(`/api/quotes/${encodeURIComponent(token)}/approve`, {
        method: 'POST',
        body: JSON.stringify({ selected_option_ids: selected, coupon_code: couponCode.trim() }),
      });
      setQuote(updated);
    } catch (err) {
      setApproveError(err instanceof Error ? err.message : 'No se pudo aprobar la cotización.');
    } finally {
      setBusy(false);
    }
  };

  const brand = studio?.studio_name ?? quote?.business_name ?? '';
  return (
    <div className="min-h-screen bg-ui-bg font-ui text-ui-text">
      <SiteHeader studioName={brand} activePage="other" labels={navLabels(studio?.content)} />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        {error && (
          <div className="rounded-ui border border-ui-border bg-ui-surface p-6 text-center">
            <h1 className="font-ui-display text-(length:--ui-text-xl)">Cotización no disponible</h1>
            <p role="alert" className="mt-2 text-sm text-ui-danger">{error}</p>
            <Link to="/" className={`mt-4 ${buttonClass('secondary')}`}>Volver al inicio</Link>
          </div>
        )}
        {!error && !quote && <p role="status" className="text-sm text-ui-muted">Cargando cotización…</p>}
        {quote && (
          <article className="space-y-6 rounded-ui border border-ui-border bg-ui-surface p-5 sm:p-8">
            <header className="space-y-1 border-b border-ui-border pb-4">
              <p className="text-sm font-medium text-ui-muted">{quote.business_name}</p>
              <h1 className="font-ui-display text-(length:--ui-text-2xl)">Cotización para {quote.client_name}</h1>
              {quote.notes && <p className="text-sm text-ui-muted">{quote.notes}</p>}
            </header>

            <section aria-label="Detalle incluido" className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-ui-muted">Detalle incluido</h2>
              <ul className="divide-y divide-ui-border rounded-ui-sm border border-ui-border bg-ui-bg">
                {quote.items.map((item, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0 font-medium">{item.quantity} × {item.name}</span>
                    <span className="shrink-0 font-semibold">{formatMoney(quote.currency, item.price * item.quantity)}</span>
                  </li>
                ))}
              </ul>
            </section>

            {quote.status === 'cotizacion' && quote.options.length > 0 && (
              <section aria-label="Extras opcionales" className="space-y-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ui-muted">
                  <Sparkles aria-hidden="true" className="h-4 w-4" /> Extras opcionales
                </h2>
                <div className="space-y-2">
                  {quote.options.map((opt) => {
                    const checked = selected.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-ui-sm border px-4 py-3 text-sm transition-colors ${checked ? 'border-ui-brand bg-ui-brand/10' : 'border-ui-border bg-ui-bg'}`}
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOption(opt.id)}
                            className="h-5 w-5 rounded border-ui-border-strong accent-ui-brand"
                          />
                          <span className="font-medium">{opt.name}</span>
                        </span>
                        <span className="shrink-0 font-semibold">+{formatMoney(quote.currency, opt.price)}</span>
                      </label>
                    );
                  })}
                </div>
              </section>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-ui-sm border border-ui-border bg-ui-bg px-4 py-4">
              <span className="text-base font-medium">Total estimado</span>
              <span className="font-ui-display text-(length:--ui-text-2xl) font-bold">
                {formatMoney(quote.currency, liveTotal)}
              </span>
            </div>

            {quote.status === 'cotizacion' ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    aria-label="Código de cupón"
                    placeholder="Cupón de descuento (opcional)"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    className="min-h-11 flex-1 rounded-ui-sm border border-ui-border-strong bg-ui-bg px-3 text-sm"
                  />
                  <Button variant="secondary" onClick={applyCoupon}>Aplicar</Button>
                </div>
                {couponMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{couponMsg}</p>}
                {couponErr && <p role="alert" className="text-xs text-ui-danger">{couponErr}</p>}
                {approveError && <p role="alert" className="text-sm text-ui-danger">{approveError}</p>}
                <Button onClick={approve} loading={busy} className="w-full">
                  Aprobar cotización
                </Button>
              </div>
            ) : (
              <div role="status" className="flex items-start gap-3 rounded-ui-sm border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm">
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="font-semibold">
                    {quote.status === 'cancelado' ? 'Cotización cancelada' : 'Cotización aprobada'}
                  </p>
                  <p className="text-ui-muted">
                    {quote.approved_at
                      ? `Confirmada el ${new Date(quote.approved_at).toLocaleString('es-CL')}.`
                      : 'Este presupuesto ya fue cerrado.'}
                  </p>
                </div>
              </div>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
