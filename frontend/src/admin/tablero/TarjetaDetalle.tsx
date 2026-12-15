import { useState } from 'react';
import { Calendar, ExternalLink, MessageSquare, User, X } from 'lucide-react';
import { t } from '../../lib/terms';
import { updateCard } from './api';
import type { BoardCard, CardPriority, DeadlineStatus } from './types';

export function deadlineBadge(status: DeadlineStatus, dueDate: string) {
  if (!dueDate) return null;
  const styles: Record<Exclude<DeadlineStatus, ''>, string> = {
    vencida: 'bg-rose-950/80 text-rose-200 border-rose-500/40',
    hoy: 'bg-amber-950/80 text-amber-200 border-amber-500/40',
    proxima: 'bg-amber-950/80 text-amber-200 border-amber-500/40',
    ok: 'bg-emerald-950/80 text-emerald-200 border-emerald-500/40',
  };
  const cls = status ? styles[status] : 'bg-slate-800 text-slate-200 border-slate-600';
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
  onClose: () => void;
  onSaved: () => Promise<void>;
  onOpenChat: (conversationId: number) => void;
  onOpenClient: (clientId: number) => void;
}

export default function TarjetaDetalle({ card, onClose, onSaved, onOpenChat, onOpenClient }: Props) {
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  const [dueDate, setDueDate] = useState(card.due_date);
  const [assignedTo, setAssignedTo] = useState(card.assigned_to);
  const [priority, setPriority] = useState<CardPriority>(card.priority);
  const [saving, setSaving] = useState(false);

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
      });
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
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1 min-w-0">
            <h3 className="text-base font-semibold text-white break-words">{card.title}</h3>
            {card.client_name && (
              <p className="text-xs text-slate-300">
                {t('{Cliente}')}: <span className="font-medium text-white">{card.client_name}</span>
                {card.balance > 0 ? ` · Saldo pendiente: $${card.balance.toFixed(2)}` : ' · Pagado'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle de tarjeta"
            className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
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
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-3 text-xs font-medium text-white hover:bg-slate-700"
              >
                <MessageSquare className="h-4 w-4" />
                Abrir chat
              </button>
            )}
            {card.client_id && (
              <button
                type="button"
                onClick={() => onOpenClient(card.client_id!)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-3 text-xs font-medium text-white hover:bg-slate-700"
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
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-3 text-xs font-medium text-white hover:bg-slate-700"
              >
                <ExternalLink className="h-4 w-4" />
                Ver galería
              </a>
            )}
          </div>
        )}

        <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-200">
            Título
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-200">
            Descripción
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-white"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-200">
              Fecha límite
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-200">
              Responsable
              <input
                type="text"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                placeholder="Nombre"
                className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder:text-slate-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-200">
              Prioridad
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as CardPriority)}
                className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              >
                <option value="baja">Baja</option>
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </label>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg bg-slate-800 px-4 text-sm font-medium text-slate-200 hover:bg-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-lg bg-amber-400 px-4 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
