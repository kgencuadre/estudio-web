import { useState } from 'react';
import type React from 'react';
import { Check, Pencil, X } from 'lucide-react';

type Props = { name: string; onSave: (name: string) => Promise<void> };

export function NombreContacto({ name, onSave }: Props) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    await onSave(value.trim());
    setEditing(false);
  };

  if (!editing) {
    return (
      <div className="flex items-center justify-center gap-1">
        <p className="min-w-0 truncate text-base font-bold text-white">{name}</p>
        <button
          type="button"
          onClick={() => { setValue(name); setEditing(true); }}
          aria-label="Cambiar nombre del contacto"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-amber-400"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={save} className="flex items-center gap-1">
      <input
        type="text"
        autoFocus
        aria-label="Nombre del contacto"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-amber-400 bg-zinc-950 px-2 text-base text-white focus:outline-none sm:text-sm"
      />
      <button type="submit" aria-label="Guardar nombre" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
        <Check className="h-4 w-4" />
      </button>
      <button type="button" onClick={() => setEditing(false)} aria-label="Cancelar cambio de nombre" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-300">
        <X className="h-4 w-4" />
      </button>
    </form>
  );
}
