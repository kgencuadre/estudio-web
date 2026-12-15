import { useState } from 'react';
import { ArrowDown, ArrowUp, Calendar, CheckSquare, ExternalLink, Image as ImageIcon, MessageSquare, Paperclip, Pencil, Plus, Send, Square, Trash2, User, X } from 'lucide-react';
import { t } from '../../lib/terms';
import { addComment, addSubtask, deleteComment, deleteSubtask, reorderSubtasks, syncCardFavorites, updateCard, updateComment, updateSubtask } from './api';
import type { BoardCard, BoardComment, BoardOptions, BoardSubtask, CardPriority, DeadlineStatus } from './types';

export function deadlineBadge(status: DeadlineStatus, dueDate: string) {
  if (!dueDate) return null;
  const styles: Record<Exclude<DeadlineStatus, ''>, string> = {
    vencida: 'bg-rose-950/80 text-rose-200 border-rose-500/40',
    hoy: 'bg-amber-950/80 text-amber-200 border-amber-500/40',
    proxima: 'bg-amber-950/80 text-amber-200 border-amber-500/40',
    ok: 'bg-emerald-950/80 text-emerald-200 border-emerald-500/40',
  };
  const cls = status ? styles[status] : 'bg-zinc-800 text-zinc-200 border-zinc-600';
  const label = status === 'vencida' ? `Vencida · ${dueDate}` : status === 'hoy' ? `Hoy · ${dueDate}` : dueDate;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${cls}`}>
      <Calendar className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

interface Props {
  card: BoardCard;
  options: BoardOptions;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onOpenChat: (conversationId: number) => void;
  onOpenClient: (clientId: number) => void;
}

export default function TarjetaDetalle({ card, options, onClose, onSaved, onOpenChat, onOpenClient }: Props) {
  const { staff, clients, packages, galleries } = options;
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  const [dueDate, setDueDate] = useState(card.due_date);
  const [assignedTo, setAssignedTo] = useState(card.assigned_to);
  const [priority, setPriority] = useState<CardPriority>(card.priority);
  const [labelsInput, setLabelsInput] = useState((card.labels ?? []).join(', '));
  const [clientId, setClientId] = useState<string>(card.client_id ? String(card.client_id) : '');
  const [packageId, setPackageId] = useState<string>(card.package_id ? String(card.package_id) : '');
  const [galleryId, setGalleryId] = useState<string>(card.gallery_id ? String(card.gallery_id) : '');
  const [subtasks, setSubtasks] = useState<BoardSubtask[]>(card.subtasks ?? []);
  const [newSubtask, setNewSubtask] = useState('');
  const [comments, setComments] = useState<BoardComment[]>(card.comments ?? []);
  const [commentText, setCommentText] = useState('');
  const [commentFile, setCommentFile] = useState<File | null>(null);
  const [commentError, setCommentError] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [saving, setSaving] = useState(false);

  const doneCount = subtasks.filter((s) => s.done).length;

  const handleToggleSubtask = async (sub: BoardSubtask) => {
    const updated = await updateSubtask(sub.id, { done: !sub.done });
    setSubtasks((prev) => prev.map((s) => (s.id === sub.id ? updated : s)));
    await onSaved();
  };

  const handleAddSubtask = async () => {
    const label = newSubtask.trim();
    if (!label) return;
    const created = await addSubtask(card.id, label);
    setSubtasks((prev) => [...prev, created]);
    setNewSubtask('');
    await onSaved();
  };

  const handleShiftSubtask = async (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= subtasks.length) return;
    const next = [...subtasks];
    [next[idx], next[target]] = [next[target], next[idx]];
    setSubtasks(next);
    await reorderSubtasks(
      card.id,
      next.map((s) => s.id),
    );
    await onSaved();
  };

  const handleDeleteSubtask = async (subId: number) => {
    await deleteSubtask(subId);
    setSubtasks((prev) => prev.filter((s) => s.id !== subId));
    await onSaved();
  };

  const handleAddComment = async () => {
    if (!commentText.trim() && !commentFile) return;
    setCommentError('');
    try {
      const created = await addComment(card.id, commentText, commentFile);
      setComments((prev) => [...prev, created]);
      setCommentText('');
      setCommentFile(null);
      await onSaved();
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'No se pudo enviar el comentario.');
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    await deleteComment(commentId);
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    await onSaved();
  };

  const handleSaveEditedComment = async (commentId: number) => {
    if (!editingCommentText.trim()) return;
    setCommentError('');
    try {
      const updated = await updateComment(commentId, editingCommentText.trim());
      setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)));
      setEditingCommentId(null);
      setEditingCommentText('');
      await onSaved();
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'No se pudo actualizar la nota.');
    }
  };

  const handleSyncFavorites = async () => {
    setCommentError('');
    try {
      const synced = await syncCardFavorites(card.id);
      setComments((prev) => {
        const exists = prev.some((c) => c.id === synced.id);
        return exists ? prev.map((c) => (c.id === synced.id ? synced : c)) : [...prev, synced];
      });
      await onSaved();
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'No se pudieron traer las seleccionadas.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await updateCard(card.id, {
        title: title.trim(),
        description,
        due_date: dueDate,
        assigned_to: assignedTo,
        priority,
        labels: labelsInput.split(',').map((s) => s.trim()).filter(Boolean),
        client_id: clientId ? Number(clientId) : null,
        package_id: packageId ? Number(packageId) : null,
        gallery_id: galleryId ? Number(galleryId) : null,
      });
      if (commentText.trim() || commentFile) {
        await addComment(card.id, commentText, commentFile);
      }
      await onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de ${card.title}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-900 p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1 min-w-0">
            <h3 className="text-base font-semibold text-white break-words">{card.title}</h3>
            {card.client_name && (
              <p className="text-xs text-zinc-300">
                {t('{Cliente}')}: <span className="font-medium text-white">{card.client_name}</span>
                {card.balance > 0 ? ` · Saldo pendiente: $${card.balance.toFixed(2)}` : ' · Pagado'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle de tarjeta"
            className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {(card.conversation_id || card.client_id || card.gallery_slug) && (
          <div className="flex flex-wrap gap-2">
            {card.conversation_id && (
              <button
                type="button"
                onClick={() => onOpenChat(card.conversation_id!)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-ui-sm border border-zinc-600 bg-zinc-800 px-3 text-xs font-medium text-white hover:bg-zinc-700"
              >
                <MessageSquare className="h-4 w-4" />
                Abrir chat
              </button>
            )}
            {card.client_id && (
              <button
                type="button"
                onClick={() => onOpenClient(card.client_id!)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-ui-sm border border-zinc-600 bg-zinc-800 px-3 text-xs font-medium text-white hover:bg-zinc-700"
              >
                <User className="h-4 w-4" />
                {t('Ver ficha {del|de la cliente}')}
              </button>
            )}
            {card.gallery_slug && (
              <a
                href={`/cliente/galeria/${card.gallery_slug}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] inline-flex items-center gap-2 rounded-ui-sm border border-zinc-600 bg-zinc-800 px-3 text-xs font-medium text-white hover:bg-zinc-700"
              >
                <ExternalLink className="h-4 w-4" />
                Ver galería
              </a>
            )}
          </div>
        )}

        <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
            Título
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
            Nota visible en la tarjeta
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Escribe aquí una nota que se verá directo en la tarjeta…"
              className="rounded-ui-sm border border-zinc-700 bg-zinc-950 p-3 text-sm text-white placeholder:text-zinc-400"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
              Fecha límite
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
              Responsable
              {staff.length > 0 ? (
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
                >
                  <option value="">Sin asignar</option>
                  {staff.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  placeholder="Nombre"
                  className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-400"
                />
              )}
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
              Prioridad
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as CardPriority)}
                className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              >
                <option value="baja">Baja</option>
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
            Etiquetas (separadas por coma)
            <input
              type="text"
              value={labelsInput}
              onChange={(e) => setLabelsInput(e.target.value)}
              placeholder="VIP, Urgente, Boda"
              className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-400"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
              {t('{Cliente}')}
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              >
                <option value="">{t('Sin {cliente}')}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
              {t('{Servicio}')}
              <select
                value={packageId}
                onChange={(e) => setPackageId(e.target.value)}
                className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              >
                <option value="">{t('Sin {servicio}')}</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
              Galería
              <select
                value={galleryId}
                onChange={(e) => setGalleryId(e.target.value)}
                className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              >
                <option value="">Sin galería</option>
                {galleries.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-ui-sm bg-zinc-800 px-4 text-sm font-medium text-zinc-200 hover:bg-zinc-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-ui-sm bg-amber-400 px-4 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>

        <div className="border-t border-zinc-800 pt-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-white">Lista de tareas</h4>
            <span className="text-xs font-medium text-zinc-300">
              {doneCount}/{subtasks.length}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            {subtasks.map((sub, idx) => (
              <div key={sub.id} className="flex items-center gap-1 rounded-ui-sm border border-zinc-800 bg-zinc-950 px-2 py-1">
                <button
                  type="button"
                  onClick={() => void handleToggleSubtask(sub)}
                  aria-label={sub.done ? `Desmarcar ${sub.title}` : `Marcar ${sub.title}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-200 hover:bg-zinc-800"
                >
                  {sub.done ? <CheckSquare className="h-4 w-4 text-emerald-400" /> : <Square className="h-4 w-4" />}
                </button>
                <span className={`flex-1 text-sm break-words ${sub.done ? 'line-through text-zinc-400' : 'text-white'}`}>
                  {sub.title}
                </span>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void handleShiftSubtask(idx, -1)}
                  aria-label={`Subir subtarea ${sub.title}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === subtasks.length - 1}
                  onClick={() => void handleShiftSubtask(idx, 1)}
                  aria-label={`Bajar subtarea ${sub.title}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteSubtask(sub.id)}
                  aria-label={`Eliminar subtarea ${sub.title}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-rose-300 hover:bg-zinc-800"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newSubtask}
              onChange={(e) => setNewSubtask(e.target.value)}
              placeholder="Añadir subtarea"
              aria-label="Añadir subtarea"
              className="min-h-[44px] flex-1 rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-400"
            />
            <button
              type="button"
              onClick={() => void handleAddSubtask()}
              aria-label="Agregar subtarea"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm bg-zinc-800 text-white hover:bg-zinc-700"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {(card.questionnaires ?? []).length > 0 && (
          <div className="border-t border-zinc-800 pt-4 flex flex-col gap-2">
            <h4 className="text-sm font-semibold text-white">Cuestionarios previos</h4>
            {(card.questionnaires ?? []).map((q) => (
              <div key={q.id} className="rounded-ui-sm border border-zinc-800 bg-zinc-950 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">{q.title}</span>
                  <span className="text-zinc-300">{q.status === 'respondido' ? 'Respondido' : 'Pendiente'}</span>
                </div>
                {q.status === 'respondido' && q.fields.map((f) => (
                  <div key={f.key}>
                    <span className="text-zinc-400">{f.label}: </span>
                    <span className="text-zinc-100">{q.answers[f.key] || '—'}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        <div className="border-t border-zinc-800 pt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-white">Comentarios internos y adjuntos</h4>
            {(card.gallery_id || card.client_id) && (
              <button
                type="button"
                onClick={() => void handleSyncFavorites()}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-ui-sm border border-zinc-700 bg-zinc-800 px-3 text-xs font-medium text-white hover:bg-zinc-700"
              >
                <ImageIcon className="h-4 w-4" />
                Traer seleccionadas de galería
              </button>
            )}
          </div>
          {commentError && (
            <div role="alert" className="rounded-ui-sm border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
              {commentError}
            </div>
          )}
          <div className="flex flex-col gap-2">
            {comments.map((c) => (
              <div key={c.id} className="rounded-ui-sm border border-zinc-800 bg-zinc-950 p-3 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-300">
                    {c.author || 'Equipo'} · {c.created_at ? c.created_at.slice(0, 10) : ''}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCommentId(c.id);
                        setEditingCommentText(c.text);
                      }}
                      aria-label="Editar nota"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800 hover:text-amber-300"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteComment(c.id)}
                      aria-label="Eliminar comentario"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {editingCommentId === c.id ? (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={2}
                      aria-label="Editar texto de la nota"
                      value={editingCommentText}
                      onChange={(e) => setEditingCommentText(e.target.value)}
                      className="w-full rounded-ui-sm border border-zinc-700 bg-zinc-900 p-2 text-sm text-white"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCommentId(null);
                          setEditingCommentText('');
                        }}
                        className="min-h-[44px] rounded-ui-sm bg-zinc-800 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveEditedComment(c.id)}
                        className="min-h-[44px] rounded-ui-sm bg-amber-400 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
                      >
                        Guardar
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-white break-words">{c.text}</p>
                )}
                {c.attachment_url && (
                  <a
                    href={c.attachment_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:underline"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    {c.attachment_name || 'Archivo adjunto'}
                  </a>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <textarea
              rows={2}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Escribe una nota interna…"
              aria-label="Comentario interno"
              className="rounded-ui-sm border border-zinc-700 bg-zinc-950 p-3 text-sm text-white placeholder:text-zinc-400"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="min-h-[44px] inline-flex items-center gap-2 rounded-ui-sm border border-zinc-700 bg-zinc-800 px-3 text-xs font-medium text-zinc-200 cursor-pointer hover:bg-zinc-700">
                <Paperclip className="h-4 w-4" />
                {commentFile ? commentFile.name : 'Adjuntar imagen o video'}
                <input
                  type="file"
                  accept="image/*,video/*"
                  className="sr-only"
                  onChange={(e) => setCommentFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <button
                type="button"
                onClick={() => void handleAddComment()}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-ui-sm bg-amber-400 px-4 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
              >
                <Send className="h-4 w-4" />
                Guardar nota
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
