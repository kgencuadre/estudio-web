import { ArrowLeft, Bot, Pause, ShoppingBag, Star } from 'lucide-react';
import type { Conversation } from '../../../types';
import { t } from '../../../lib/terms';
import { type ChatsTabProps, formatTime, getDisplayName, getInitials } from './comun';
import { CHANNEL_NAME, avatarStyle } from './comunCanal';
import { MenuAcciones } from './MenuAcciones';

type Props = Pick<ChatsTabProps, 'onToggleStar' | 'onToggleAi' | 'onToggleArchive' | 'onDeleteConversation' | 'onOrganize'> & {
  activeConv: Conversation;
  onBack: () => void;
  onOpenCard: () => void;
  onSearch: () => void;
  selling: boolean;
  onSell: () => void;
};

export function CabeceraChat({ activeConv, onToggleStar, onToggleAi, onToggleArchive, onDeleteConversation, onOrganize, onBack, onOpenCard, onSearch, selling, onSell }: Props) {
  const name = getDisplayName(activeConv);
  const paused = Boolean(activeConv.ai_paused);
  return (
    <header data-cabecera className="flex shrink-0 items-center gap-1.5 border-b border-zinc-800 bg-zinc-900/90 px-2 py-2 sm:px-3">
      <button
        type="button"
        onClick={onBack}
        aria-label="Volver a la lista de chats"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 md:hidden"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>

      <button type="button" onClick={onOpenCard} title={t('Ver ficha del {cliente}')} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 text-left hover:bg-zinc-800/60">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarStyle(activeConv.channel)}`}>
          {getInitials(name)}
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1">
            <h4 className="truncate text-sm font-bold text-white">{name}</h4>
            {activeConv.is_starred && <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" aria-label="Destacado" />}
          </span>
          <span className="block truncate text-xs text-zinc-400">
            {CHANNEL_NAME[activeConv.channel] ?? 'Web'}
            {activeConv.stage ? ` · ${activeConv.stage}` : ''}
          </span>
        </span>
      </button>

      {!activeConv.blocked && (
        <button
          type="button" onClick={onSell} aria-expanded={selling} aria-label="Vender desde el chat" title={t('{Servicios}, {citas} y cobros')}
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${selling ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-300 hover:bg-zinc-800'}`}
        >
          <ShoppingBag className="h-4 w-4" />
        </button>
      )}

      <button
        type="button"
        onClick={() => void onToggleAi(activeConv.id, !activeConv.ai_paused)}
        title={activeConv.ai_resume_at
          ? `La IA vuelve a las ${formatTime(activeConv.ai_resume_at)}. Tocar para que responda ya`
          : paused ? 'Respondes tú. Tocar para que responda la IA' : 'Responde la IA. Tocar para responder tú'}
        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
          paused ? 'border-amber-400/40 bg-amber-400/15 text-amber-300' : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
        }`}
      >
        {paused ? <Pause className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
        <span className="sm:hidden">{paused ? 'Tú' : 'IA'}</span>
        <span className="hidden sm:inline">{paused ? 'Humano' : 'IA Activa'}</span>
      </button>

      <MenuAcciones
        activeConv={activeConv} onOpenCard={onOpenCard} onToggleStar={onToggleStar} onToggleArchive={onToggleArchive}
        onOrganize={onOrganize} onBack={onBack} onSearch={onSearch}
        onDelete={() => { void onDeleteConversation(activeConv.id); onBack(); }}
      />
    </header>
  );
}
