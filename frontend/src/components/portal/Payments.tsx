import type { PortalPayment } from './api';
import { money } from './format';

export function Payments({ payment, currency }: { payment: PortalPayment; currency: string }) {
  if (!payment.total && !payment.paid) return null;
  const rows: [string, number][] = payment.total
    ? [['Total', payment.total], ['Pagado', payment.paid], payment.credit ? ['Saldo a favor', payment.credit] : ['Saldo pendiente', payment.balance]]
    : [['Pagado', payment.paid]];
  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-ui-display text-(length:--ui-text-xl)">Pagos</h2>
      <dl className="grid gap-3 sm:grid-cols-3">
        {rows.map(([label, amount]) => (
          <div key={label} className="rounded-ui border border-ui-border bg-ui-surface p-4">
            <dt className="text-sm text-ui-muted">{label}</dt>
            <dd className="font-semibold text-(length:--ui-text-xl) break-words">{money(currency, amount)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
