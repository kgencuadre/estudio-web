import { useMemo, useState } from 'react';
import type { Conversation } from '../../../types';
import { type ChannelFilter, PRESET_LABELS, getDisplayName, isUnread } from './comun';

function matchesChannel(c: Conversation, filter: ChannelFilter): boolean {
  if (filter === 'archived') return Boolean(c.is_archived);
  if (c.is_archived) return false;
  if (filter === 'unread') return isUnread(c);
  if (filter === 'blocked') return Boolean(c.blocked);
  if (filter === 'starred') return Boolean(c.is_starred);
  if (filter === 'paused') return Boolean(c.ai_paused);
  return filter === 'active' || c.channel === filter;
}

function matchesText(c: Conversation, query: string): boolean {
  if (!query) return true;
  const last = c.messages.at(-1)?.content || '';
  return [getDisplayName(c), c.phone || '', last].some((text) => text.toLowerCase().includes(query));
}

export function useFiltroChats(conversations: Conversation[]) {
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('active');
  const [labelFilter, setLabelFilter] = useState('');

  const allUsedLabels = useMemo(
    () => [...new Set([...PRESET_LABELS.map((l) => l.name), ...conversations.flatMap((c) => c.labels || [])])],
    [conversations],
  );

  /** Chats que cumplen el filtro y la etiqueta, sin mirar el texto: limitan la búsqueda de mensajes, como en WhatsApp. */
  const scopeIds = useMemo(() => {
    if (channelFilter === 'active' && !labelFilter) return null;
    return new Set(
      conversations.filter((c) => matchesChannel(c, channelFilter) && (!labelFilter || (c.labels || []).includes(labelFilter))).map((c) => c.id),
    );
  }, [conversations, channelFilter, labelFilter]);

  const filteredConversations = useMemo(() => {
    const query = search.trim().toLowerCase();
    return conversations.filter(
      (c) => matchesChannel(c, channelFilter) && (!labelFilter || (c.labels || []).includes(labelFilter)) && matchesText(c, query),
    );
  }, [conversations, search, channelFilter, labelFilter]);

  return { search, setSearch, channelFilter, setChannelFilter, labelFilter, setLabelFilter, allUsedLabels, filteredConversations, scopeIds };
}
