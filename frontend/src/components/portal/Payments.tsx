import { Download } from 'lucide-react';
import { Button } from '../../ui/Button';
import type { PortalPayment, PortalReceipt } from './api';
import { money } from './format';

async function downloadReceipt(url: string, id: number, token: string) {
  const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!resp.ok) return;
  const blob = await resp.blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `comprobante-${id}.pdf`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function Payments({
  payment,
  currency,
  receipts = [],
  token = '',
}: {
  payment: PortalPayment;
  currency: string;
  receipts?: PortalReceipt[];
  token?: string;
}) {
  if (!payment.total && !payment.paid && receipts.length === 0) return null;
  const rows: [string, number][] = payment.total
    ? [['Total', payment.total], ['Pagado', payment.paid], payment.credit ? ['Saldo a favor', payment.credit] : ['Saldo pendiente', payment.balance]]
    : [['Pagado', payment.paid]];
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-ui-display text-(length:--ui-text-xl)">Pagos y recibos</h2>
      <dl className="grid gap-3 sm:grid-cols-3">
        {rows.map(([label, amount]) => (
          <div key={label} className="rounded-ui border border-ui-border bg-ui-surface p-4">
            <dt className="text-sm text-ui-muted">{label}</dt>
            <dd className="font-semibold text-(length:--ui-text-xl) break-words">{money(currency, amount)}</dd>
          </div>
        ))}
      </dl>
      {receipts.length > 0 && (
        <ul className="space-y-2">
          {receipts.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-ui border border-ui-border bg-ui-surface px-4 py-3 text-sm">
              <div>
                <p className="font-semibold">{money(currency, r.amount)}</p>
                <p className="text-xs text-ui-muted">{r.paid_on} · {r.method}</p>
              </div>
              <Button variant="secondary" onClick={() => void downloadReceipt(r.receipt_url, r.id, token)}>
                <Download className="h-4 w-4" aria-hidden="true" /> Recibo PDF
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
