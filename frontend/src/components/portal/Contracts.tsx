import { Link } from 'react-router-dom';
import { Download, FileSignature } from 'lucide-react';
import { buttonClass } from '../../ui/Button';
import type { PortalContract } from './api';
import { money } from './format';

export function Contracts({ contracts, currency }: { contracts: PortalContract[]; currency: string }) {
  if (!contracts.length) return null;
  return (
    <section aria-label="Tus acuerdos" className="flex flex-col gap-2">
      <h2 className="font-ui-display text-(length:--ui-text-xl)">Acuerdos</h2>
      <ul className="space-y-2">
        {contracts.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-ui border border-ui-border bg-ui-surface p-4 text-sm">
            <div className="min-w-0">
              <p className="font-semibold break-words">{c.title}</p>
              <p className="text-xs text-ui-muted">
                {money(currency, c.amount)} · {c.status === 'firmado' ? 'Firmado' : 'Pendiente de firma'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {c.status === 'firmado' && c.pdf_url ? (
                <a href={c.pdf_url} className={buttonClass('secondary')}>
                  <Download className="h-4 w-4" aria-hidden="true" /> Descargar PDF
                </a>
              ) : (
                <Link to={c.sign_url} className={buttonClass('primary')}>
                  <FileSignature className="h-4 w-4" aria-hidden="true" /> Revisar y firmar
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
