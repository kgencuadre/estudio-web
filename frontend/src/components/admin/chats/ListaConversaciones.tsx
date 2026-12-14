import { Search, Star } from 'lucide-react';
import type { Conversation } from '../../../types';
import { type ChannelFilter, formatTime, getDisplayName, getInitials, getLabelStyle } from './comun';

type Props = {
  search: string;
  setSearch: (value: string) => void;
  labelFilter: string;
  setLabelFilter: (value: string) => void;
  allUsedLabels: string[];
  channelFilter: ChannelFilter;
  setChannelFilter: (value: ChannelFilter) => void;
  filteredConversations: Conversation[];
  activeId: number | undefined;
  onSelect: (convId: number) => void;
  onToggleStar: (convId: number) => Promise<void>;
  onLoadMore?: () => void;
};

export function ListaConversaciones({ search, setSearch, labelFilter, setLabelFilter, allUsedLabels, channelFilter, setChannelFilter, filteredConversations, activeId, onSelect, onToggleStar, onLoadMore }: Props) {
  return (
    <>
      {/* Search & Filters */}
      <div className="space-y-2 border-b border-zinc-800 p-2.5">
        <div className="flex gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-4 left-2.5 h-3.5 w-3.5 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar chat o teléfono..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 min-h-11 py-1.5 pr-2.5 pl-8 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <select
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            className="min-h-11 max-w-[110px] rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-300"
            title="Filtrar por etiqueta"
          >
            <option value="">Etiqueta</option>
            {allUsedLabels.map((lbl) => (
              <option key={lbl} value={lbl}>
                {lbl}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-1 text-xs">
          {(
            [
              ['active', 'Activos'],
              ['starred', '★ Destacados'],
              ['whatsapp', 'WhatsApp'],
              ['instagram', 'Instagram'],
              ['web', 'Web'],
              ['paused', 'Humano'],
              ['archived', 'Archivados'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setChannelFilter(key)}
              className={`min-h-11 min-w-11 shrink-0 rounded-lg px-3 py-1 font-medium transition ${
                channelFilter === key
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 divide-y divide-zinc-800/60 overflow-y-auto">
        {filteredConversations.length === 0 ? (
          <p className="p-6 text-center text-xs text-zinc-400">No hay chats en esta vista.</p>
        ) : (
          filteredConversations.map((conv) => {
            const displayName = getDisplayName(conv);
            const lastMsg = conv.messages[conv.messages.length - 1];
            const isSelected = activeId === conv.id;
            return (
              <div
                key={conv.id}
                data-conversacion={conv.id}
                onClick={() => {
                  onSelect(conv.id);
                }}
                className={`flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition ${
                  isSelected ? 'bg-zinc-800/90' : 'hover:bg-zinc-800/40'
                }`}
              >
                <div className="relative shrink-0">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold ${
                      conv.channel === 'whatsapp'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : conv.channel === 'instagram'
                        ? 'bg-pink-500/20 text-pink-300'
                        : 'bg-amber-400/20 text-amber-300'
                    }`}
                  >
                    {getInitials(displayName)}
                  </div>
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-zinc-900 ${
                      conv.channel === 'whatsapp'
                        ? 'bg-emerald-500'
                        : conv.channel === 'instagram'
                        ? 'bg-pink-500'
                        : 'bg-amber-400'
                    }`}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      data-abrir
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(conv.id);
                      }}
                      className="-my-2 inline-flex h-11 min-w-0 flex-1 items-center rounded text-left text-xs font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <span className="truncate">{displayName}</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleStar(conv.id);
                        }}
                        className="-my-2 inline-flex h-11 w-11 items-center justify-center rounded hover:bg-zinc-700/60"
                        title={conv.is_starred ? 'Quitar estrella' : 'Destacar y exportar chat'}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            conv.is_starred ? 'fill-amber-400 text-amber-400' : 'text-zinc-600 hover:text-amber-300'
                          }`}
                        />
                      </button>
                      <span className="text-xs text-zinc-400">
                        {lastMsg ? formatTime(lastMsg.created_at) : formatTime(conv.updated_at)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-zinc-400">
                    {lastMsg ? `${lastMsg.role === 'assistant' ? 'Tú: ' : ''}${lastMsg.content || (lastMsg.attachment_url ? '📎 Archivo' : '')}` : 'Sin mensajes'}
                  </p>
                  {((conv.labels && conv.labels.length > 0) || conv.client_id || conv.ai_paused) && (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {conv.client_id && (
                        <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-xs font-semibold text-emerald-300">
                          BD
                        </span>
                      )}
                      {conv.ai_paused && (
                        <span className="rounded bg-amber-400/20 px-1 py-0.2 text-xs font-semibold text-amber-300">
                          Humano
                        </span>
                      )}
                      {(conv.labels || []).slice(0, 2).map((lbl) => (
                        <span
                          key={lbl}
                          className={`rounded border px-1.5 py-0.2 text-xs font-medium ${getLabelStyle(lbl)}`}
                        >
                          {lbl}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        {onLoadMore && (
          <button type="button" onClick={onLoadMore} className="min-h-11 w-full text-xs font-semibold text-zinc-300 hover:bg-zinc-800/40">
            Ver más chats
          </button>
        )}
      </div>
    </>
  );
}
