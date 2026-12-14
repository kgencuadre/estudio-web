import { useState } from 'react';
import type React from 'react';
import { PRESET_LABELS, getLabelStyle } from './comun';

type Props = { labels: string[]; onChange: (labels: string[]) => Promise<void> };

export function EtiquetasFicha({ labels, onChange }: Props) {
  const [custom, setCustom] = useState('');
  const names = [...new Set([...PRESET_LABELS.map((l) => l.name), ...labels])];

  const toggle = (label: string) => onChange(labels.includes(label) ? labels.filter((l) => l !== label) : [...labels, label]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = custom.trim();
    if (!label) return;
    if (!labels.includes(label)) await onChange([...labels, label]);
    setCustom('');
  };

  return (
    <section className="space-y-2">
      <h6 className="text-xs font-semibold text-zinc-400 uppercase">Etiquetas</h6>
      <div className="flex flex-wrap gap-1.5">
        {names.map((label) => {
          const active = labels.includes(label);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              aria-label={label}
              onClick={() => void toggle(label)}
              className={`min-h-11 min-w-11 rounded-full border px-3 text-xs font-medium ${
                active ? `${getLabelStyle(label)} ring-1 ring-white/40` : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white'
              }`}
            >
              {active ? '✓ ' : '+ '}
              {label}
            </button>
          );
        })}
      </div>
      <form onSubmit={add} className="flex gap-1.5">
        <input
          type="text"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          aria-label="Nueva etiqueta"
          placeholder="Nueva etiqueta…"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-base text-white sm:text-sm"
        />
        <button type="submit" className="min-h-11 rounded-lg bg-sky-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-sky-400">
          Añadir
        </button>
      </form>
    </section>
  );
}
