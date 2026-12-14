import { useState } from 'react';
import { Image, Pencil, Plus } from 'lucide-react';
import { Editor } from './Editor';
import type { Rapida, useRapidas } from './useRapidas';

export function matches(replies: Rapida[] | null, typed: string): Rapida[] {
  const search = typed.slice(1).toLowerCase();
  return (replies ?? []).filter((r) => r.shortcut.startsWith(search));
}

type Props = ReturnType<typeof useRapidas> & {
  typed: string;
  onPick: (reply: Rapida) => void;
  onEditing: (editing: boolean) => void;
};

/** La lista que sale encima de la caja al escribir «/». */
export function Rapidas({ replies, error, save, remove, typed, onPick, onEditing }: Props) {
  const [editing, setEditing] = useState<Rapida | 'nueva'>();
  const found = matches(replies, typed);
  const edit = (value?: Rapida | 'nueva') => {
    setEditing(value);
    onEditing(value !== undefined);
  };

  return (
    <div data-rapidas className="max-h-[45dvh] overflow-y-auto border-b border-zinc-800">
      {error && <p role="alert" className="px-3 py-2 text-xs text-red-400">{error}</p>}
      {editing ? (
        <Editor reply={editing === 'nueva' ? undefined : editing} onSave={save} onRemove={remove} onClose={() => edit(undefined)} />
      ) : (
        <>
          <ul aria-label="Respuestas rápidas" className="divide-y divide-zinc-800/60">
            {found.map((reply) => (
              <li key={reply.id} className="flex items-center">
                <button type="button" data-rapida onClick={() => onPick(reply)} className="min-h-11 min-w-0 flex-1 px-3 py-2 text-left hover:bg-zinc-800/60">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                    /{reply.shortcut}
                    {reply.photo_url && <Image role="img" aria-label="Con foto" className="h-3.5 w-3.5" />}
                  </span>
                  <span className="line-clamp-2 text-xs break-words text-zinc-300">{reply.filled}</span>
                </button>
                <button type="button" onClick={() => edit(reply)} aria-label={`Editar /${reply.shortcut}`} title="Editar" className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-white">
                  <Pencil className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          {replies && !found.length && <p className="px-3 py-2 text-xs text-zinc-400">{replies.length ? 'Ningún atajo empieza así.' : 'Aún no hay respuestas rápidas.'}</p>}
          <button type="button" onClick={() => edit('nueva')} className="flex min-h-11 w-full items-center gap-2 px-3 text-xs font-semibold text-emerald-300 hover:bg-zinc-800/60">
            <Plus className="h-4 w-4" /> Nueva respuesta rápida
          </button>
        </>
      )}
    </div>
  );
}
