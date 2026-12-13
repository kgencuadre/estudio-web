import { Search } from 'lucide-react';

export function Buscador({ etiqueta, valor, onChange }: { etiqueta: string; valor: string; onChange: (valor: string) => void }) {
  return (
    <div className="relative min-w-52 flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
      <input type="search" aria-label={etiqueta} placeholder={`${etiqueta}…`} value={valor} onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950 pr-3 pl-9 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none" />
    </div>
  );
}
