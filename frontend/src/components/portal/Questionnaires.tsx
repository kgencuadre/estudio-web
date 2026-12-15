import { Link } from 'react-router-dom';
import { ClipboardCheck, ClipboardList } from 'lucide-react';
import { buttonClass } from '../../ui/Button';
import type { PortalQuestionnaire } from './api';

export function Questionnaires({ items }: { items: PortalQuestionnaire[] }) {
  if (!items.length) return null;
  return (
    <section aria-label="Cuestionarios" className="flex flex-col gap-2">
      <h2 className="font-ui-display text-(length:--ui-text-xl)">Cuestionarios</h2>
      <ul className="space-y-2">
        {items.map((q) => (
          <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 rounded-ui border border-ui-border bg-ui-surface p-4 text-sm">
            <div className="min-w-0">
              <p className="font-semibold break-words">{q.title}</p>
              <p className="text-xs text-ui-muted">{q.status === 'respondido' ? 'Completado' : 'Pendiente'}</p>
            </div>
            <Link to={q.url} className={buttonClass(q.status === 'respondido' ? 'secondary' : 'primary')}>
              {q.status === 'respondido'
                ? <><ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Ver respuestas</>
                : <><ClipboardList className="h-4 w-4" aria-hidden="true" /> Responder</>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
