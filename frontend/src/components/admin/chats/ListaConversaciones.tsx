import type { Conversation } from '../../../types';
import type { ChannelFilter } from './comun';
import { FilaChat } from './FilaChat';
import { FiltrosChats } from './FiltrosChats';
import type { InboxCounts } from './organizar';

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
  counts: InboxCounts;
};

export function ListaConversaciones({ search, setSearch, labelFilter, setLabelFilter, allUsedLabels, channelFilter, setChannelFilter, filteredConversations, activeId, onSelect, onToggleStar, onLoadMore, counts }: Props) {
  return (
    <>
      <FiltrosChats
        search={search} setSearch={setSearch} labelFilter={labelFilter} setLabelFilter={setLabelFilter}
        allUsedLabels={allUsedLabels} channelFilter={channelFilter} setChannelFilter={setChannelFilter} counts={counts}
      />

      {/* Conversation List */}
      <div className="flex-1 divide-y divide-zinc-800/60 overflow-y-auto">
        {filteredConversations.length === 0 ? (
          <p className="p-6 text-center text-xs text-zinc-400">No hay chats en esta vista.</p>
        ) : (
          filteredConversations.map((conv) => (
            <FilaChat key={conv.id} conv={conv} isSelected={activeId === conv.id} onSelect={onSelect} onToggleStar={onToggleStar} />
          ))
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
