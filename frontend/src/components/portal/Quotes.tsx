import { Link } from 'react-router-dom';
import { Receipt } from 'lucide-react';
import { buttonClass } from '../../ui/Button';
import type { PortalQuote } from './api';
import { money } from './format';

const LABELS: Record<string, string> = {
  cotizacion: 'Pendiente de aprobación',
  pedido: 'Aprobado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

export function Quotes({ quotes, currency }: { quotes: PortalQuote[]; currency: string }) {
  if (!quotes.length) return null;
  return (
    <section aria-label="Cotizaciones" className="flex flex-col gap-2">
      <h2 className="font-ui-display text-(length:--ui-text-xl)">Cotizaciones y pedidos</h2>
      <ul className="space-y-2">
        {quotes.map((q) => (
          <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 rounded-ui border border-ui-border bg-ui-surface p-4 text-sm">
            <div>
              <p className="font-semibold">Presupuesto #{q.id} · {money(currency, q.total)}</p>
              <p className="text-xs text-ui-muted">{LABELS[q.status] || q.status}</p>
            </div>
            {q.quote_url && (
              <Link to={q.quote_url} className={buttonClass(q.status === 'cotizacion' ? 'primary' : 'secondary')}>
                <Receipt className="h-4 w-4" aria-hidden="true" /> {q.status === 'cotizacion' ? 'Revisar y aprobar' : 'Ver detalle'}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
