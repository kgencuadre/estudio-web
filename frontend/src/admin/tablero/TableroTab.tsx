import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowRightLeft, Bell, Calendar, Check, CheckSquare, Kanban, ListChecks, Pencil, Plus, StickyNote, Trash2, User, X } from 'lucide-react';
import { t } from '../../lib/terms';
import {
  createCard,
  createColumn,
  deleteCard,
  deleteColumn,
  getBoard,
  getBoardOptions,
  getDeliveries,
  moveCard,
  reorderColumns,
  updateCard,
  updateColumn,
} from './api';
import PlantillasServicio from './PlantillasServicio';
import ReglasTablero from './ReglasTablero';
import TarjetaDetalle, { deadlineBadge } from './TarjetaDetalle';
import type { BoardCard, BoardColumn, BoardDeliveriesData, BoardOptions } from './types';

interface TableroProps {
  onOpenChat: (conversationId: number) => void;
  onOpenClient: (clientId: number) => void;
}

export default function TableroTab({ onOpenChat, onOpenClient }: TableroProps) {
  const [columns, setColumns] = useState<BoardColumn[]>([]);
  const [allLabels, setAllLabels] = useState<string[]>([]);
  const [deliveries, setDeliveries] = useState<BoardDeliveriesData>({ cards: [], overloaded_days: [], scope: 'week' });
  const [options, setOptions] = useState<BoardOptions>({ clients: [], packages: [], galleries: [], staff: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeColId, setActiveColId] = useState<number | null>(null);

  const [view, setView] = useState<'tablero' | 'semana' | 'calendario'>('tablero');
  const [calendarScope, setCalendarScope] = useState<'week' | 'month'>('week');
  const [filterStaff, setFilterStaff] = useState('');
  const [filterLabel, setFilterLabel] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterOverdue, setFilterOverdue] = useState(false);

  const [newColOpen, setNewColOpen] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [editingColId, setEditingColId] = useState<number | null>(null);
  const [editingColName, setEditingColName] = useState('');

  const [addingCardColId, setAddingCardColId] = useState<number | null>(null);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardClientId, setNewCardClientId] = useState<string>('');
  const [newCardPackageId, setNewCardPackageId] = useState<string>('');
  const [newCardDueDate, setNewCardDueDate] = useState('');
  const [movingCard, setMovingCard] = useState<BoardCard | null>(null);
  const [selectedCard, setSelectedCard] = useState<BoardCard | null>(null);
  const [editingNoteCardId, setEditingNoteCardId] = useState<number | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{ cardId: number; columnId: number; preview: string } | null>(null);
  const [dragCardId, setDragCardId] = useState<number | null>(null);
  const [dragOverColId, setDragOverColId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const filters = {
        assigned_to: filterStaff,
        label: filterLabel,
        priority: filterPriority,
        overdue: filterOverdue,
      };
      const scope = view === 'calendario' ? calendarScope : 'week';
      const [data, opts, deliv] = await Promise.all([
        getBoard(filters),
        getBoardOptions(),
        getDeliveries(scope, filters),
      ]);
      setColumns(data.columns);
      setAllLabels(data.labels ?? []);
      setOptions(opts);
      setDeliveries(deliv);
      setActiveColId((prev) =>
        prev && data.columns.some((c) => c.id === prev) ? prev : (data.columns[0]?.id ?? null),
      );
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el tablero.');
    } finally {
      setLoading(false);
    }
  }, [filterStaff, filterLabel, filterPriority, filterOverdue, view, calendarScope]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveCardNote = async (cardId: number) => {
    setSavingNote(true);
    try {
      await updateCard(cardId, { description: editingNoteText.trim() });
      setEditingNoteCardId(null);
      setEditingNoteText('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la nota.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleCreateColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newColName.trim();
    if (!name) return;
    try {
      const col = await createColumn(name);
      setNewColName('');
      setNewColOpen(false);
      setActiveColId(col.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la columna.');
    }
  };

  const handleRenameColumn = async (colId: number) => {
    const name = editingColName.trim();
    if (!name) return;
    try {
      await updateColumn(colId, { name });
      setEditingColId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo renombrar la columna.');
    }
  };

  const handleDeleteColumn = async (colId: number) => {
    if (!window.confirm('¿Borrar esta columna? Esta acción no se puede deshacer.')) return;
    try {
      await deleteColumn(colId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar la columna.');
    }
  };

  const handleShiftColumn = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= columns.length) return;
    const ids = columns.map((c) => c.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    try {
      await reorderColumns(ids);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo reordenar las columnas.');
    }
  };

  const handleCreateCard = async (e: React.FormEvent, columnId: number) => {
    e.preventDefault();
    const title = newCardTitle.trim();
    if (!title) return;
    try {
      await createCard({
        column_id: columnId,
        title,
        client_id: newCardClientId ? Number(newCardClientId) : null,
        package_id: newCardPackageId ? Number(newCardPackageId) : null,
        due_date: newCardDueDate,
      });
      setNewCardTitle('');
      setNewCardClientId('');
      setNewCardPackageId('');
      setNewCardDueDate('');
      setAddingCardColId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la tarjeta.');
    }
  };

  const handleMoveCard = async (cardId: number, targetColumnId: number, position?: number, confirmRule = false) => {
    try {
      const res = await moveCard(cardId, targetColumnId, position, confirmRule);
      setMovingCard(null);
      setActiveColId(targetColumnId);
      if (res.rule_result?.needs_confirmation && !confirmRule) {
        setPendingConfirm({ cardId, columnId: targetColumnId, preview: res.rule_result.preview_message });
      } else {
        setPendingConfirm(null);
      }
      await load();
      if (res.rule_result?.notice_error) {
        setError(`No se pudo avisar al cliente: ${res.rule_result.notice_error}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo mover la tarjeta.');
    }
  };

  const handleDeleteCard = async (cardId: number) => {
    if (!window.confirm('¿Borrar esta tarjeta? Esta acción no se puede deshacer.')) return;
    try {
      await deleteCard(cardId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar la tarjeta.');
    }
  };

  if (loading) {
    return <div className="p-6 text-sm text-zinc-300">Cargando tablero…</div>;
  }

  const renderColumn = (col: BoardColumn, index: number, isMobileView: boolean) => (
    <section
      key={col.id}
      data-columna={col.id}
      aria-label={col.name}
      onDragOver={(e) => { e.preventDefault(); if (dragOverColId !== col.id) setDragOverColId(col.id); }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverColId(null);
        if (dragCardId !== null) {
          void handleMoveCard(dragCardId, col.id);
          setDragCardId(null);
        }
      }}
      className={
        `${dragOverColId === col.id && dragCardId !== null ? 'ring-2 ring-amber-400/70 ' : ''}${isMobileView
          ? 'w-full rounded-ui border border-zinc-800 bg-zinc-900/90 p-3 flex flex-col gap-3'
          : 'min-w-[10.5rem] flex-1 basis-0 group/col md:relative rounded-ui border border-zinc-800 bg-zinc-900/90 p-2 flex flex-col gap-2'}`
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 md:flex-nowrap">
        {editingColId === col.id ? (
          <div className="flex flex-1 items-center gap-1">
            <input
              type="text"
              value={editingColName}
              onChange={(e) => setEditingColName(e.target.value)}
              aria-label="Nombre de columna"
              className="min-h-[44px] w-full rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            />
            <button
              type="button"
              onClick={() => void handleRenameColumn(col.id)}
              aria-label="Guardar nombre de columna"
              className="min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-6 md:w-6 inline-flex items-center justify-center rounded-ui-sm bg-emerald-600 text-white hover:bg-emerald-500"
            >
              <Check className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setEditingColId(null)}
              aria-label="Cancelar edición"
              className="min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-6 md:w-6 inline-flex items-center justify-center rounded-ui-sm bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <h3 className="truncate text-sm font-semibold text-white" title={col.name}>{col.name}</h3>
              <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-medium text-zinc-200">
                {col.cards.length}
              </span>
            </div>
            <div className="ml-auto flex items-center shrink-0 md:absolute md:right-1 md:top-1 md:rounded md:bg-zinc-900 md:shadow md:opacity-0 md:transition-opacity md:group-hover/col:opacity-100 md:focus-within:opacity-100">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => void handleShiftColumn(index, -1)}
                aria-label={`Mover columna ${col.name} a la izquierda`}
                className="min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-6 md:w-6 inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={index === columns.length - 1}
                onClick={() => void handleShiftColumn(index, 1)}
                aria-label={`Mover columna ${col.name} a la derecha`}
                className="min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-6 md:w-6 inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingColId(col.id);
                  setEditingColName(col.name);
                }}
                aria-label={`Renombrar columna ${col.name}`}
                className="min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-6 md:w-6 inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800"
              >
                <Pencil className="h-4 w-4" />
              </button>
              {col.cards.length === 0 && (
                <button
                  type="button"
                  onClick={() => void handleDeleteColumn(col.id)}
                  aria-label={`Eliminar columna ${col.name}`}
                  className="min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-6 md:w-6 inline-flex items-center justify-center rounded-ui-sm text-rose-300 hover:bg-zinc-800"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2 md:max-h-[calc(100svh-13rem)] md:overflow-y-auto md:pr-0.5">
        {col.cards.map((card, cardIdx) => (
          <article
            key={card.id}
            data-tarjeta={card.id}
            draggable
            onDragStart={() => setDragCardId(card.id)}
            onDragEnd={() => setDragCardId(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (dragCardId !== null && dragCardId !== card.id) {
                void handleMoveCard(dragCardId, col.id, cardIdx);
                setDragCardId(null);
              }
            }}
            className={`rounded-ui-sm border border-zinc-700/80 bg-zinc-800/90 flex flex-col cursor-grab active:cursor-grabbing ${dragCardId === card.id ? 'opacity-40' : ''} ${isMobileView ? 'p-3 gap-2' : 'group relative p-2 gap-1 hover:border-zinc-500'}`}
          >
            {!isMobileView ? (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedCard(card)}
                  className="w-full text-left text-[13px] leading-snug font-medium text-white hover:text-amber-300 break-words pr-5"
                >
                  {card.title}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCard(card.id)}
                  aria-label={`Eliminar tarjeta ${card.title}`}
                  className="absolute right-1 top-1 hidden h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-700 hover:text-rose-300 group-hover:inline-flex focus:inline-flex"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                {(card.client_name || card.package_name || card.due_date || card.assigned_to || card.subtasks_total > 0 || card.balance > 0 || card.description || card.comments.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1 text-[11px] text-zinc-300">
                    {deadlineBadge(card.deadline_status, card.due_date)}
                    {card.package_name && <span className="rounded bg-zinc-900 px-1.5 py-px text-amber-200">{card.package_name}</span>}
                    {card.assigned_to && <span className="inline-flex items-center gap-0.5 rounded bg-zinc-900 px-1.5 py-px"><User className="h-3 w-3" />{card.assigned_to}</span>}
                    {card.subtasks_total > 0 && <span className="inline-flex items-center gap-0.5"><CheckSquare className="h-3 w-3" />{card.subtasks_done}/{card.subtasks_total}</span>}
                    {card.balance > 0 && <span className="rounded border border-amber-500/40 px-1.5 py-px text-amber-200">${card.balance.toFixed(0)}</span>}
                    {card.description && <StickyNote className="h-3 w-3" aria-label="Tiene nota" />}
                    {card.comments.length > 0 && <span>💬 {card.comments.length}</span>}
                  </div>
                )}
              </>
            ) : (
              <>
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedCard(card)}
                className="min-h-[44px] flex-1 text-left text-sm font-medium text-white hover:text-amber-300 break-words"
              >
                {card.title}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteCard(card.id)}
                aria-label={`Eliminar tarjeta ${card.title}`}
                className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-700 hover:text-rose-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            {card.client_name && (
              <p className="text-xs text-zinc-300 truncate">{card.client_name}</p>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              {card.package_name && (
                <span className="inline-flex items-center rounded-md bg-zinc-900 px-2 py-0.5 text-xs text-amber-200">
                  {card.package_name}
                </span>
              )}
              {deadlineBadge(card.deadline_status, card.due_date)}
              {card.assigned_to && (
                <span className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2 py-0.5 text-xs text-zinc-200">
                  <User className="h-3.5 w-3.5" />
                  {card.assigned_to}
                </span>
              )}
              {card.subtasks_total > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2 py-0.5 text-xs text-zinc-200">
                  <CheckSquare className="h-3.5 w-3.5" />
                  {card.subtasks_done}/{card.subtasks_total}
                </span>
              )}
              {card.balance > 0 && (
                <span className="inline-flex items-center rounded-md border border-amber-500/40 bg-amber-950/60 px-2 py-0.5 text-xs font-medium text-amber-200">
                  Saldo ${card.balance.toFixed(0)}
                </span>
              )}
            </div>
            {editingNoteCardId === card.id ? (
              <div className="flex flex-col gap-2 rounded-ui-sm border border-zinc-700 bg-zinc-900/90 p-2.5">
                <textarea
                  rows={2}
                  value={editingNoteText}
                  onChange={(e) => setEditingNoteText(e.target.value)}
                  placeholder="Escribe la nota de esta tarjeta…"
                  aria-label={`Nota de ${card.title}`}
                  className="w-full rounded-ui-sm border border-zinc-700 bg-zinc-950 p-2 text-xs text-white placeholder:text-zinc-400"
                />
                <div className="flex flex-wrap justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteCardId(null);
                      setEditingNoteText('');
                    }}
                    className="min-h-[44px] rounded-ui-sm bg-zinc-800 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={() => void handleSaveCardNote(card.id)}
                    className="min-h-[44px] rounded-ui-sm bg-amber-400 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                  >
                    {savingNote ? 'Guardando…' : 'Guardar nota'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {card.description && (
                  <p className="rounded-ui-sm border border-zinc-700/80 bg-zinc-900/80 px-2.5 py-2 text-xs text-zinc-100 break-words">
                    {card.description}
                  </p>
                )}
                {card.comments.length > 0 && (
                  <ul className="space-y-1">
                    {card.comments.map((cm) => (
                      <li key={cm.id} className="rounded-ui-sm border border-zinc-800 bg-zinc-900/60 px-2.5 py-1.5 text-xs text-zinc-200 break-words">
                        {cm.text}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingNoteCardId(card.id);
                  setEditingNoteText(card.description || '');
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-ui-sm border border-zinc-600 bg-zinc-900 px-3 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
              >
                <StickyNote className="h-3.5 w-3.5" />
                {card.description ? 'Editar nota' : 'Agregar nota'}
              </button>
              <button
                type="button"
                onClick={() => setMovingCard(card)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-ui-sm border border-zinc-600 bg-zinc-900 px-3 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Mover a…
              </button>
            </div>
              </>
            )}
          </article>
        ))}
      </div>

      {addingCardColId === col.id ? (
        <form onSubmit={(e) => void handleCreateCard(e, col.id)} className="flex flex-col gap-2">
          <input
            type="text"
            value={newCardTitle}
            onChange={(e) => setNewCardTitle(e.target.value)}
            placeholder="Título del trabajo"
            aria-label="Título de la tarjeta"
            className="min-h-[44px] w-full rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-400"
          />
          {options.clients.length > 0 && (
            <select
              value={newCardClientId}
              onChange={(e) => setNewCardClientId(e.target.value)}
              aria-label={t('{Cliente} de la tarjeta')}
              className="min-h-[44px] w-full rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            >
              <option value="">{t('Sin {cliente} vinculado')}</option>
              {options.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {options.packages.length > 0 && (
            <select
              value={newCardPackageId}
              onChange={(e) => setNewCardPackageId(e.target.value)}
              aria-label={t('{Servicio} de la tarjeta')}
              className="min-h-[44px] w-full rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            >
              <option value="">{t('Sin {servicio}')}</option>
              {options.packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={newCardDueDate}
            onChange={(e) => setNewCardDueDate(e.target.value)}
            aria-label="Fecha límite de la tarjeta"
            className="min-h-[44px] w-full rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[44px] flex-1 rounded-ui-sm bg-amber-400 px-3 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
            >
              Añadir tarjeta
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingCardColId(null);
                setNewCardTitle('');
              }}
              aria-label="Cancelar tarjeta"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setAddingCardColId(col.id);
            setNewCardTitle('');
          }}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-ui-sm border border-dashed border-zinc-700 px-3 text-sm font-medium text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800/60"
        >
          <Plus className="h-4 w-4" />
          Nueva tarjeta
        </button>
      )}
    </section>
  );

  const activeColIndex = Math.max(0, columns.findIndex((c) => c.id === activeColId));
  const activeCol = columns[activeColIndex];

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Vistas del tablero">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'tablero'}
            onClick={() => setView('tablero')}
            className={`min-h-[44px] md:min-h-9 inline-flex items-center gap-2 rounded-ui-sm px-3 text-sm font-medium ${
              view === 'tablero' ? 'bg-amber-400 text-zinc-950 font-semibold' : 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <Kanban className="h-4 w-4" />
            Tablero
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'semana'}
            onClick={() => setView('semana')}
            className={`min-h-[44px] md:min-h-9 inline-flex items-center gap-2 rounded-ui-sm px-3 text-sm font-medium ${
              view === 'semana' ? 'bg-amber-400 text-zinc-950 font-semibold' : 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            Mi semana
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'calendario'}
            onClick={() => setView('calendario')}
            className={`min-h-[44px] md:min-h-9 inline-flex items-center gap-2 rounded-ui-sm px-3 text-sm font-medium ${
              view === 'calendario' ? 'bg-amber-400 text-zinc-950 font-semibold' : 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <Calendar className="h-4 w-4" />
            Calendario
          </button>
        </div>

        {newColOpen ? (
          <form onSubmit={(e) => void handleCreateColumn(e)} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="Nombre de la columna"
              aria-label="Nombre de la nueva columna"
              className="min-h-[44px] md:min-h-9 rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-400"
            />
            <button
              type="submit"
              className="min-h-[44px] md:min-h-9 rounded-ui-sm bg-amber-400 px-4 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
            >
              Crear columna
            </button>
            <button
              type="button"
              onClick={() => {
                setNewColOpen(false);
                setNewColName('');
              }}
              aria-label="Cancelar nueva columna"
              className="min-h-[44px] md:min-h-9 min-w-[44px] inline-flex items-center justify-center rounded-ui-sm bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNewColOpen(true)}
              className="min-h-[44px] md:min-h-9 inline-flex items-center gap-2 rounded-ui-sm bg-amber-400 px-4 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
            >
              <Plus className="h-4 w-4" />
              Nueva columna
            </button>
            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              className="min-h-[44px] md:min-h-9 inline-flex items-center gap-2 rounded-ui-sm border border-zinc-700 bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"
            >
              <ListChecks className="h-4 w-4" />
              Plantillas
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="min-h-[44px] md:min-h-9 inline-flex items-center gap-2 rounded-ui-sm border border-zinc-700 bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"
            >
              <Bell className="h-4 w-4" />
              Reglas
            </button>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-ui-sm border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Barra de filtros */}
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <select
          value={filterStaff}
          onChange={(e) => setFilterStaff(e.target.value)}
          aria-label="Filtrar por responsable"
          className="min-h-[44px] md:min-h-9 min-w-0 rounded-ui-sm border border-zinc-700 bg-zinc-900 px-3 text-xs text-white"
        >
          <option value="">Todos los responsables</option>
          {options.staff.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          value={filterLabel}
          onChange={(e) => setFilterLabel(e.target.value)}
          aria-label="Filtrar por etiqueta"
          className="min-h-[44px] md:min-h-9 min-w-0 rounded-ui-sm border border-zinc-700 bg-zinc-900 px-3 text-xs text-white"
        >
          <option value="">Todas las etiquetas</option>
          {allLabels.map((lbl) => (
            <option key={lbl} value={lbl}>
              {lbl}
            </option>
          ))}
        </select>
        <select
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
          aria-label="Filtrar por prioridad"
          className="min-h-[44px] md:min-h-9 min-w-0 rounded-ui-sm border border-zinc-700 bg-zinc-900 px-3 text-xs text-white"
        >
          <option value="">Todas las prioridades</option>
          <option value="urgente">Urgente</option>
          <option value="alta">Alta</option>
          <option value="normal">Normal</option>
          <option value="baja">Baja</option>
        </select>
        <button
          type="button"
          aria-pressed={filterOverdue}
          onClick={() => setFilterOverdue((v) => !v)}
          className={`min-h-[44px] md:min-h-9 rounded-ui-sm border px-3 text-xs font-medium ${
            filterOverdue
              ? 'border-rose-500 bg-rose-950/80 text-rose-200'
              : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
          }`}
        >
          Solo atrasadas
        </button>
      </div>

      {view === 'tablero' && (
        <>
          {/* Vista móvil (< 768px): selector de columnas + columna activa */}
          <div className="flex flex-col gap-3 md:hidden">
            <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Columnas del tablero">
              {columns.map((col) => {
                const selected = col.id === activeCol?.id;
                return (
                  <button
                    key={col.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveColId(col.id)}
                    className={
                      selected
                        ? 'min-h-[44px] shrink-0 rounded-ui-sm bg-amber-400 px-3 text-sm font-semibold text-zinc-950'
                        : 'min-h-[44px] shrink-0 rounded-ui-sm border border-zinc-700 bg-zinc-900 px-3 text-sm font-medium text-zinc-200'
                    }
                  >
                    {col.name} ({col.cards.length})
                  </button>
                );
              })}
            </div>
            {activeCol && renderColumn(activeCol, activeColIndex, true)}
          </div>

          {/* Vista computador (>= 768px): columnas en fila */}
          <div className="hidden md:flex items-start gap-2 overflow-x-auto pb-2">
            {columns.map((col, idx) => renderColumn(col, idx, false))}
          </div>
        </>
      )}

      {view === 'semana' && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-white">Entregas vencidas y de esta semana ({deliveries.cards.length})</h3>
          {deliveries.cards.length === 0 ? (
            <p className="rounded-ui border border-zinc-800 bg-zinc-900/70 p-4 text-sm text-zinc-300">
              No hay entregas pendientes en esta semana con los filtros actuales.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {deliveries.cards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSelectedCard(card)}
                  className="min-h-[44px] rounded-ui border border-zinc-800 bg-zinc-900 p-4 text-left flex flex-col gap-2 hover:border-zinc-600"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white break-words">{card.title}</span>
                    <span className="text-xs text-zinc-300 shrink-0">{card.column_name}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {deadlineBadge(card.deadline_status, card.due_date)}
                    {card.assigned_to && <span className="text-xs text-zinc-300">{card.assigned_to}</span>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'calendario' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCalendarScope('week')}
                className={`min-h-[44px] rounded-ui-sm px-3 text-xs font-medium ${
                  calendarScope === 'week' ? 'bg-amber-400 text-zinc-950 font-semibold' : 'border border-zinc-700 bg-zinc-900 text-zinc-200'
                }`}
              >
                Esta semana
              </button>
              <button
                type="button"
                onClick={() => setCalendarScope('month')}
                className={`min-h-[44px] rounded-ui-sm px-3 text-xs font-medium ${
                  calendarScope === 'month' ? 'bg-amber-400 text-zinc-950 font-semibold' : 'border border-zinc-700 bg-zinc-900 text-zinc-200'
                }`}
              >
                Este mes
              </button>
            </div>
            {deliveries.overloaded_days.length > 0 && (
              <div className="rounded-ui-sm border border-amber-500/40 bg-amber-950/60 px-3 py-2 text-xs text-amber-200">
                Días sobrecargados: {deliveries.overloaded_days.map((d) => `${d.date} (${d.count})`).join(', ')}
              </div>
            )}
          </div>
          {deliveries.cards.length === 0 ? (
            <p className="rounded-ui border border-zinc-800 bg-zinc-900/70 p-4 text-sm text-zinc-300">
              No hay entregas con fecha límite en este rango.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {deliveries.cards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSelectedCard(card)}
                  className="min-h-[44px] flex flex-wrap items-center justify-between gap-2 rounded-ui border border-zinc-800 bg-zinc-900 px-4 py-3 text-left hover:border-zinc-600"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {deadlineBadge(card.deadline_status, card.due_date)}
                    <span className="text-sm font-medium text-white truncate">{card.title}</span>
                  </div>
                  <span className="text-xs text-zinc-300">
                    {card.column_name}
                    {card.assigned_to ? ` · ${card.assigned_to}` : ''}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Hoja rápida «Mover a…» */}
      {movingCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Mover ${movingCard.title}`}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-900 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-base font-semibold text-white">Mover tarjeta a…</h4>
              <button
                type="button"
                onClick={() => setMovingCard(null)}
                aria-label="Cerrar diálogo de mover"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-zinc-300 truncate">{movingCard.title}</p>
            <div className="flex flex-col gap-2">
              {columns.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  disabled={col.id === movingCard.column_id}
                  onClick={() => void handleMoveCard(movingCard.id, col.id)}
                  className="min-h-[44px] w-full rounded-ui-sm border border-zinc-700 bg-zinc-800 px-4 text-left text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-40"
                >
                  {col.name}
                  {col.id === movingCard.column_id ? ' (actual)' : ''}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {selectedCard && (
        <TarjetaDetalle
          card={selectedCard}
          options={options}
          onClose={() => setSelectedCard(null)}
          onSaved={load}
          onOpenChat={(conversationId) => {
            setSelectedCard(null);
            onOpenChat(conversationId);
          }}
          onOpenClient={(clientId) => {
            setSelectedCard(null);
            onOpenClient(clientId);
          }}
        />
      )}
      {templatesOpen && <PlantillasServicio onClose={() => setTemplatesOpen(false)} />}
      {rulesOpen && <ReglasTablero onClose={() => setRulesOpen(false)} />}

      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar aviso"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-900 p-5 flex flex-col gap-3">
            <h4 className="text-base font-semibold text-white">{t('¿Enviar aviso {al|a la cliente}?')}</h4>
            <p className="rounded-ui-sm border border-zinc-800 bg-zinc-950 p-3 text-sm text-zinc-200">{pendingConfirm.preview}</p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="min-h-[44px] rounded-ui-sm bg-zinc-800 px-4 text-sm font-medium text-zinc-200 hover:bg-zinc-700"
              >
                No enviar
              </button>
              <button
                type="button"
                onClick={() => void handleMoveCard(pendingConfirm.cardId, pendingConfirm.columnId, undefined, true)}
                className="min-h-[44px] rounded-ui-sm bg-amber-400 px-4 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
              >
                Enviar aviso
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
