import { FolderOpen, Pin } from 'lucide-react';
import { excerpt, type Mensaje } from './mensaje';

interface Props { pinned: Mensaje | undefined; onGoPinned: (message: Mensaje) => void; onOpenFiles: () => void }

/** Pegada arriba del hilo: el mensaje fijado y la entrada a la galería. */
export function BarraHilo({ pinned, onGoPinned, onOpenFiles }: Props) {
  return (
    <div data-barra-hilo className="vidrio flex shrink-0 items-center gap-1 border-b border-zinc-800 px-2">
      {pinned ? (
        <button type="button" data-fijado onClick={() => onGoPinned(pinned)} aria-label={`Mensaje fijado: ${excerpt(pinned)}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-xs text-zinc-200 hover:bg-zinc-800/60">
          <Pin className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
          <span className="truncate">{excerpt(pinned)}</span>
        </button>
      ) : <span className="flex-1" />}
      <button type="button" onClick={onOpenFiles} aria-label="Archivos y enlaces" title="Archivos y enlaces" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800">
        <FolderOpen className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
