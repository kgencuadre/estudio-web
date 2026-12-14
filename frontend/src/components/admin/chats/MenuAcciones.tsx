import { useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Ban, Bell, BellOff, MessageCircleMore, MoreVertical, Pin, PinOff, Search, Star, Trash2, UserRound } from 'lucide-react';
import type { Conversation } from '../../../types';
import { esAtencion } from '../../../api';
import { t } from '../../../lib/terms';
import { getDisplayName } from './comun';
import type { ChatChanges } from './organizar';

type Props = {
  activeConv: Conversation;
  onOpenCard: () => void;
  onToggleStar: (convId: number) => Promise<void>;
  onToggleArchive: (convId: number) => Promise<void>;
  onDelete: () => void;
  onOrganize: (convId: number, changes: ChatChanges) => Promise<void>;
  onBack: () => void;
  onSearch: () => void;
};

const ITEM = 'flex min-h-11 w-full items-center gap-2.5 px-3.5 text-left text-sm hover:bg-zinc-800';

export function MenuAcciones({ activeConv, onOpenCard, onToggleStar, onToggleArchive, onDelete, onOrganize, onBack, onSearch }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  const organize = (changes: ChatChanges) => run(() => void onOrganize(activeConv.id, changes));
  const block = run(() => {
    const blocked = !activeConv.blocked;
    if (blocked && !confirm(`¿Bloquear a "${getDisplayName(activeConv)}"? Sus mensajes dejarán de llegar a la bandeja.`)) return;
    void onOrganize(activeConv.id, { blocked });
  });

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Más acciones"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-zinc-300 hover:bg-zinc-800"
      >
        <MoreVertical className="h-5 w-5" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" aria-hidden="true" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute top-12 right-0 z-30 w-56 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 py-1 text-zinc-200 shadow-2xl">
            <button type="button" role="menuitem" autoFocus onClick={run(onOpenCard)} className={ITEM}>
              <UserRound className="h-4 w-4 text-sky-400" /> {t('Ficha del {cliente}')}
            </button>
            <button type="button" role="menuitem" onClick={run(onSearch)} className={ITEM}>
              <Search className="h-4 w-4" /> Buscar en el chat
            </button>
            {/* Al marcarlo como no leído se vuelve a la lista, para que no se lea solo. */}
            <button type="button" role="menuitem" onClick={run(() => { void onOrganize(activeConv.id, { unread: true }); onBack(); })} className={ITEM}>
              <MessageCircleMore className="h-4 w-4 text-emerald-400" /> Marcar como no leído
            </button>
            <button type="button" role="menuitem" onClick={organize({ pinned: !activeConv.pinned })} className={ITEM}>
              {activeConv.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
              {activeConv.pinned ? 'Desfijar chat' : 'Fijar arriba'}
            </button>
            <button type="button" role="menuitem" onClick={organize({ muted: !activeConv.muted })} className={ITEM}>
              {activeConv.muted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              {activeConv.muted ? 'Quitar silencio' : 'Silenciar avisos'}
            </button>
            <button type="button" role="menuitem" onClick={run(() => void onToggleStar(activeConv.id))} className={ITEM}>
              <Star className={`h-4 w-4 ${activeConv.is_starred ? 'fill-amber-400 text-amber-400' : 'text-amber-300'}`} />
              {activeConv.is_starred ? 'Quitar de Destacados' : 'Destacar y exportar'}
            </button>
            <button type="button" role="menuitem" onClick={run(() => void onToggleArchive(activeConv.id))} className={ITEM}>
              {activeConv.is_archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
              {activeConv.is_archived ? 'Restaurar chat' : 'Archivar chat'}
            </button>
            <button type="button" role="menuitem" onClick={block} className={`${ITEM} text-rose-300`}>
              <Ban className="h-4 w-4" /> {activeConv.blocked ? 'Desbloquear contacto' : 'Bloquear contacto'}
            </button>
            {!esAtencion() && (
              <button
                type="button"
                role="menuitem"
                onClick={run(() => {
                  if (confirm(`¿Eliminar permanentemente el chat con "${getDisplayName(activeConv)}"?`)) onDelete();
                })}
                className={`${ITEM} text-rose-300`}
              >
                <Trash2 className="h-4 w-4" /> Eliminar chat
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
