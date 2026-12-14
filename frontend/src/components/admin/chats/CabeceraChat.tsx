import { t } from '../../../lib/terms';
import type React from 'react';
import { Archive, ArchiveRestore, ArrowLeft, Bot, Check, Pause, Pencil, Phone, Star, Tag, Trash2, UserCheck, UserPlus, X } from 'lucide-react';
import type { Conversation } from '../../../types';
import { PRESET_LABELS, type ChatsTabProps, getDisplayName, getInitials, getLabelStyle } from './comun';
import { esAtencion } from '../../../api';

type Props = Pick<ChatsTabProps, 'onToggleStar' | 'onToggleAi' | 'onToggleArchive' | 'onDeleteConversation'> & {
  activeConv: Conversation;
  onBack: () => void;
  editingName: boolean;
  setEditingName: (value: boolean) => void;
  nameInput: string;
  setNameInput: (value: string) => void;
  handleSaveRename: (e: React.FormEvent) => Promise<void>;
  savingClient: boolean;
  handleSaveToDb: () => Promise<void>;
  showLabelMenu: boolean;
  setShowLabelMenu: React.Dispatch<React.SetStateAction<boolean>>;
  customLabel: string;
  setCustomLabel: (value: string) => void;
  toggleLabelOnActive: (label: string) => Promise<void>;
  addCustomLabel: (e: React.FormEvent) => Promise<void>;
};

export function CabeceraChat({
  activeConv, onToggleStar, onToggleAi, onToggleArchive, onDeleteConversation, onBack,
  editingName, setEditingName, nameInput, setNameInput, handleSaveRename, savingClient, handleSaveToDb,
  showLabelMenu, setShowLabelMenu, customLabel, setCustomLabel, toggleLabelOnActive, addCustomLabel,
}: Props) {
  return (
    <header className="shrink-0 space-y-2 border-b border-zinc-800 bg-zinc-900/90 px-3 py-2.5 sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver a la lista de chats"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              activeConv.channel === 'whatsapp'
                ? 'bg-emerald-500/20 text-emerald-300'
                : activeConv.channel === 'instagram'
                ? 'bg-pink-500/20 text-pink-300'
                : 'bg-amber-400/20 text-amber-300'
            }`}
          >
            {getInitials(getDisplayName(activeConv))}
          </div>

          <div className="min-w-0">
            {editingName ? (
              <form onSubmit={handleSaveRename} className="flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  aria-label="Nombre del contacto"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-40 rounded-lg border border-amber-400 bg-zinc-950 px-2 py-0.5 text-xs font-semibold text-white focus:outline-none sm:w-52"
                />
                <button type="submit" aria-label="Guardar nombre" className="inline-flex h-11 w-11 items-center justify-center rounded bg-emerald-500 text-zinc-950 hover:bg-emerald-400">
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  aria-label="Cancelar cambio de nombre"
                  className="inline-flex h-11 w-11 items-center justify-center rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                >
                  <X className="h-3 w-3" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5">
                <h4 className="truncate text-sm font-bold text-white">{getDisplayName(activeConv)}</h4>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(getDisplayName(activeConv));
                    setEditingName(true);
                  }}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-amber-400"
                  title="Cambiar nombre del contacto"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span className="font-semibold uppercase text-zinc-300">
                {activeConv.channel === 'whatsapp' ? 'WhatsApp' : activeConv.channel === 'instagram' ? 'Instagram' : 'Web'}
              </span>
              {activeConv.stage && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase ${
                    activeConv.stage === 'CIERRE'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : activeConv.stage === 'ESCALADO'
                      ? 'bg-rose-500/20 text-rose-300'
                      : activeConv.stage === 'OBJECION'
                      ? 'bg-amber-400/20 text-amber-300'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {activeConv.stage}
                </span>
              )}
              {activeConv.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3" /> {activeConv.phone}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleStar(activeConv.id)}
            className={`inline-flex min-h-11 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              activeConv.is_starred
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-amber-400/40'
            }`}
            title="Al marcar estrella se exporta a Markdown y ejecuta automatizaciones"
          >
            <Star className={`h-3.5 w-3.5 ${activeConv.is_starred ? 'fill-amber-400 text-amber-400' : ''}`} />
            {activeConv.is_starred ? 'Destacado' : 'Estrella'}
          </button>

          <button
            type="button"
            onClick={() => setShowLabelMenu((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Tag className="h-3 w-3 text-sky-400" /> Etiquetas
          </button>

          {activeConv.client_id ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
              <UserCheck className="h-3 w-3" /> En BD
            </span>
          ) : !esAtencion() && (
            <button
              type="button"
              onClick={handleSaveToDb}
              disabled={savingClient}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              <UserPlus className="h-3 w-3" /> {savingClient ? '...' : t('Añadir a {Clientes}')}
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleAi(activeConv.id)}
            className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeConv.ai_paused
                ? 'border border-amber-400/40 bg-amber-400/15 text-amber-300'
                : 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {activeConv.ai_paused ? <Pause className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
            {activeConv.ai_paused ? 'Humano' : 'IA Activa'}
          </button>

          <button
            type="button"
            onClick={() => onToggleArchive(activeConv.id)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            title={activeConv.is_archived ? 'Desarchivar chat' : 'Archivar chat'}
          >
            {activeConv.is_archived ? <ArchiveRestore className="h-3 w-3" /> : <Archive className="h-3 w-3" />}
            {activeConv.is_archived ? 'Restaurar' : 'Archivar'}
          </button>

          {!esAtencion() && <button
            type="button"
            onClick={() => {
              if (confirm(`¿Eliminar permanentemente el chat con "${getDisplayName(activeConv)}"?`)) {
                onDeleteConversation(activeConv.id);
                onBack();
              }
            }}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            title="Eliminar chat permanentemente"
          >
            <Trash2 className="h-3 w-3" />
          </button>}
        </div>
      </div>

      {/* Active Labels Bar & WhatsApp Business Label Picker */}
      {((activeConv.labels && activeConv.labels.length > 0) || showLabelMenu) && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-800/70 pt-2">
          {(activeConv.labels || []).map((lbl) => (
            <span
              key={lbl}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${getLabelStyle(lbl)}`}
            >
              {lbl}
              <button type="button" onClick={() => toggleLabelOnActive(lbl)} aria-label={`Quitar etiqueta ${lbl}`} className="-my-2 inline-flex h-11 w-11 items-center justify-center hover:text-white">
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {showLabelMenu && (
        <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {PRESET_LABELS.map((preset) => {
              const active = (activeConv.labels || []).includes(preset.name);
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => toggleLabelOnActive(preset.name)}
                  className={`min-h-11 rounded-full border px-3 py-0.5 text-xs font-medium transition ${
                    active ? `${preset.badgeClass} ring-1 ring-white/40` : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {preset.name}
                </button>
              );
            })}
          </div>
          <form onSubmit={addCustomLabel} className="flex gap-1.5">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Nueva etiqueta personalizada..."
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-white"
            />
            <button
              type="submit"
              className="min-h-11 rounded-lg bg-sky-500 px-3 py-1 text-xs font-semibold text-zinc-950 hover:bg-sky-400"
            >
              Añadir
            </button>
          </form>
        </div>
      )}
    </header>
  );
}
