import { Search } from 'lucide-react';
import type { ChannelFilter } from './comun';
import type { InboxCounts } from './organizar';

type Props = {
  search: string;
  setSearch: (value: string) => void;
  labelFilter: string;
  setLabelFilter: (value: string) => void;
  allUsedLabels: string[];
  channelFilter: ChannelFilter;
  setChannelFilter: (value: ChannelFilter) => void;
  counts: InboxCounts;
};

export function FiltrosChats({ search, setSearch, labelFilter, setLabelFilter, allUsedLabels, channelFilter, setChannelFilter, counts }: Props) {
  const chips: [ChannelFilter, string, number?][] = [
    ['active', 'Activos'],
    ['unread', 'No leídos', counts.unread],
    ['starred', '★ Destacados'],
    ['whatsapp', 'WhatsApp'],
    ['instagram', 'Instagram'],
    ['web', 'Web'],
    ['paused', 'Humano'],
    ['archived', 'Archivados', counts.archived],
    ...(counts.blocked || channelFilter === 'blocked' ? [['blocked', 'Bloqueados', counts.blocked] as [ChannelFilter, string, number]] : []),
  ];
  return (
    <div className="space-y-2 border-b border-zinc-800 p-2.5">
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-4 left-2.5 h-3.5 w-3.5 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar chat o teléfono..."
            className="min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950 py-1.5 pr-2.5 pl-8 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <select
          value={labelFilter}
          onChange={(e) => setLabelFilter(e.target.value)}
          className="min-h-11 max-w-[140px] rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-300"
          title="Filtrar por etiqueta"
          aria-label="Filtrar por etiqueta"
        >
          <option value="">Etiqueta</option>
          {allUsedLabels.map((label) => (
            <option key={label} value={label}>
              {counts.labels[label] ? `${label} (${counts.labels[label]})` : label}
            </option>
          ))}
        </select>
      </div>
      <div data-filtros className="flex gap-1 overflow-x-auto text-xs [scrollbar-width:none]">
        {chips.map(([key, label, total]) => (
          <button
            key={key}
            type="button"
            aria-pressed={channelFilter === key}
            onClick={() => setChannelFilter(key)}
            className={`min-h-11 min-w-11 shrink-0 rounded-lg px-3 py-1 font-medium transition ${
              channelFilter === key ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {total ? `${label} ${total}` : label}
          </button>
        ))}
      </div>
    </div>
  );
}
