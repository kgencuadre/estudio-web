import { formatTime } from './comun';
import type { Hallazgo, useBusqueda } from './buscar';

type Props = ReturnType<typeof useBusqueda> & { showContact?: boolean; onPick: (found: Hallazgo) => void };

export function Hallazgos({ query, results, error, showContact = false, onPick }: Props) {
  if (query.length < 2) return null;
  if (error) return <p role="alert" className="p-3 text-xs text-red-400">{error}</p>;
  if (!results) return <p className="p-3 text-xs text-zinc-400">Buscando…</p>;
  if (!results.length) return <p className="p-3 text-xs text-zinc-400">Ningún mensaje dice eso.</p>;
  return (
    <ul aria-label="Mensajes encontrados" className="divide-y divide-zinc-800/60">
      {results.map((found) => (
        <li key={found.message_id}>
          <button type="button" data-hallazgo onClick={() => onPick(found)} className="min-h-11 w-full px-3 py-2 text-left hover:bg-zinc-800/60">
            <span className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-white">{showContact ? found.contact_name : found.role === 'user' ? found.contact_name : 'Tú'}</span>
              <span className="shrink-0 text-zinc-400">{new Date(found.created_at).toLocaleDateString('es', { day: 'numeric', month: 'short' })} · {formatTime(found.created_at)}</span>
            </span>
            <span className="mt-0.5 line-clamp-2 text-xs break-words text-zinc-300">{found.content}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
