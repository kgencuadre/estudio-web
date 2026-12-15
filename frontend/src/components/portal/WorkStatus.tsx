import { CheckCircle2, Clock } from 'lucide-react';
import type { PortalWorkItem } from './api';

export function WorkStatus({ items }: { items: PortalWorkItem[] }) {
  if (!items.length) return null;
  return (
    <section aria-label="Estado de tu trabajo" className="flex flex-col gap-2">
      <h2 className="font-ui-display text-(length:--ui-text-xl)">Estado de tu trabajo</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id} className="space-y-2 rounded-ui border border-ui-border bg-ui-surface p-4 text-sm">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-semibold break-words">{item.title}</h3>
              <span className="shrink-0 rounded-full bg-ui-brand/15 px-2.5 py-0.5 text-xs font-semibold text-ui-text">
                {item.stage}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-ui-muted">
              {item.due_date && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Entrega estimada: {item.due_date}
                </span>
              )}
              {item.subtasks_total > 0 && (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Avance: {item.subtasks_done}/{item.subtasks_total}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
