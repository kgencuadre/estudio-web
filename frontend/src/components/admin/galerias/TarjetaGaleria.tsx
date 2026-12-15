import { t } from '../../../lib/terms';
import type React from 'react';
import { Camera, Check, ChevronDown, ChevronUp, Clock, Copy, ExternalLink, Heart, Image as ImageIcon, Lock, MessageCircle, RefreshCw, Timer, Trash2, Upload } from 'lucide-react';
import type { Gallery } from '../../../types';
import { AvanceSubida } from './AvanceSubida';
import { enlaceWhatsApp } from './compartir';
import { EditorExpiracion, EditorPin } from './EditoresGaleria';
import { formatCountdown } from './formato';
import { FotosGaleria } from './FotosGaleria';
import type { ExpiryUnit, GalleriesTabProps } from './tipos';
import type { useSubida } from './useSubida';

type Props = Pick<
  GalleriesTabProps,
  'driveCfg' | 'onUpdateGalleryDownloads' | 'onPatchGallery' | 'onUpdateGalleryExpiry' | 'onUpdateGalleryPin' | 'onSyncGalleryDrive' | 'onToggleFeatured' | 'onDeletePhoto' | 'onDeleteGallery' | 'copiedSlug' | 'onCopyLink'
> &
  ReturnType<typeof useSubida> & {
    g: Gallery;
    clientPhone: string;
    nowMs: number;
    isExpanded: boolean;
    toggleExpand: (id: number) => void;
    isDragging: boolean;
    setDragOverId: React.Dispatch<React.SetStateAction<number | null>>;
    syncingDriveId: number | null;
    setSyncingDriveId: (id: number | null) => void;
    downloadSavingId: number | null;
    setDownloadSavingId: (id: number | null) => void;
    editingPinId: number | null;
    setEditingPinId: (id: number | null) => void;
    editPinVal: string;
    setEditPinVal: (value: string) => void;
    editingExpiryId: number | null;
    setEditingExpiryId: (id: number | null) => void;
    editExpiryVal: string;
    setEditExpiryVal: (value: string) => void;
    editExpiryUnit: ExpiryUnit;
    setEditExpiryUnit: (unit: ExpiryUnit) => void;
    onShowFavorites: (gallery: Gallery) => void;
  };

const ACCION = 'inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-3 text-center text-xs font-medium leading-tight';

export function TarjetaGaleria({
  g, nowMs, isExpanded, toggleExpand, isDragging, setDragOverId, uploads, uploadWithProgress, retryUpload, cancelUpload, clientPhone,
  driveCfg, syncingDriveId, setSyncingDriveId, downloadSavingId, setDownloadSavingId, editingPinId, setEditingPinId,
  editPinVal, setEditPinVal, editingExpiryId, setEditingExpiryId, editExpiryVal, setEditExpiryVal, editExpiryUnit,
  setEditExpiryUnit, onShowFavorites, onUpdateGalleryDownloads, onPatchGallery, onUpdateGalleryExpiry, onUpdateGalleryPin,
  onSyncGalleryDrive, onToggleFeatured, onDeletePhoto, onDeleteGallery, copiedSlug, onCopyLink,
}: Props) {
  const countdown = g.expires_at ? formatCountdown(g.expires_at, nowMs) : null;
  const activeUpload = uploads[g.id];

  return (
    <article
      aria-label={g.title}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOverId(g.id);
      }}
      onDragLeave={() => setDragOverId((prev) => (prev === g.id ? null : prev))}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverId(null);
        uploadWithProgress(g.id, e.dataTransfer.files);
      }}
      className={`overflow-hidden rounded-2xl border transition ${
        isDragging
          ? 'border-dashed border-amber-400 bg-amber-400/10'
          : 'border-zinc-800/90 bg-zinc-900/70 hover:border-zinc-700'
      }`}
    >
      <div className="grid min-w-0 grid-cols-1 gap-3 p-3 sm:p-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 max-w-full break-words text-sm font-bold leading-snug text-white [overflow-wrap:anywhere]">{g.title}</h3>
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-medium text-zinc-300">
              {g.photos.length} {g.photos.length === 1 ? 'foto' : 'fotos'}
            </span>
            <label className="relative focus-within:ring-2 focus-within:ring-amber-400 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-950/70 px-2.5 py-1 text-xs font-medium text-zinc-200">
              <input type="checkbox" checked={g.allow_download} disabled={downloadSavingId === g.id} onChange={async e => { const enabled = e.target.checked; setDownloadSavingId(g.id); try { await onUpdateGalleryDownloads(g.id, enabled); } finally { setDownloadSavingId(null); } }} className="h-3.5 w-3.5 accent-amber-400" />
              {downloadSavingId === g.id ? 'Guardando…' : 'Permitir descargas'}
            </label>
            {onPatchGallery && (
              <label className="relative focus-within:ring-2 focus-within:ring-amber-400 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-950/70 px-2.5 py-1 text-xs font-medium text-zinc-200">
                <input
                  type="checkbox"
                  checked={Boolean(g.require_full_payment)}
                  onChange={(e) => void onPatchGallery(g.id, { require_full_payment: e.target.checked }, e.target.checked ? 'Descarga condicionada al pago' : 'Descarga libre')}
                  className="h-3.5 w-3.5 accent-amber-400"
                />
                Pago completo + marca
              </label>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingPinId(editingPinId === g.id ? null : g.id);
                setEditPinVal(g.access_pin || '');
              }}
              title="Configurar PIN de acceso"
              className={`inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                g.has_pin
                  ? 'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                  : 'bg-zinc-800/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              <Lock className="h-3 w-3" />
              {g.has_pin ? `PIN: ${g.access_pin}` : 'Sin PIN'}
            </button>
            {countdown ? (
              <button
                type="button"
                onClick={() => {
                  setEditingExpiryId(editingExpiryId === g.id ? null : g.id);
                  setEditExpiryVal('30');
                  setEditExpiryUnit('days');
                }}
                title="Editar cronómetro de eliminación"
                className={`inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
                  countdown.urgent
                    ? 'bg-red-500/15 text-red-300 hover:bg-red-500/25'
                    : 'bg-amber-400/15 text-amber-300 hover:bg-amber-400/25'
                }`}
              >
                <Clock className="h-3 w-3" /> {countdown.text}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingExpiryId(editingExpiryId === g.id ? null : g.id);
                  setEditExpiryVal('30');
                  setEditExpiryUnit('days');
                }}
                title="Agregar cronómetro de auto-eliminación"
                className="inline-flex min-h-11 items-center gap-1 rounded-full bg-zinc-800/80 px-2.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <Timer className="h-3 w-3" /> Sin expiración
              </button>
            )}
          </div>
          <p className="mt-1 truncate text-xs text-zinc-400">
            {g.client_name ? `${t('{Cliente}')}: ${g.client_name} • ` : ''}
            {g.event_date ? `${g.event_date} • ` : ''}
            <code className="text-amber-300/90">/cliente/galeria/{g.slug}</code>
          </p>
          {(g.selection_locked || (g.included_favorites ?? 0) > 0) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-zinc-300">
              <span>
                Selección: {g.selected_count ?? g.photos.filter((p) => p.is_client_favorite).length}
                {(g.included_favorites ?? 0) > 0 ? ` / ${g.included_favorites} incluidas` : ''}
                {(g.extra_count ?? 0) > 0 ? ` (${g.extra_count} extra)` : ''}
              </span>
              {g.selection_locked && onPatchGallery && (
                <button
                  type="button"
                  onClick={() => void onPatchGallery(g.id, { selection_locked: false }, 'Selección reabierta')}
                  className="min-h-11 rounded-lg border border-zinc-700 px-3 text-xs font-medium text-amber-300 hover:bg-zinc-800"
                >
                  Reabrir selección
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-2 items-stretch gap-1.5 sm:flex sm:flex-wrap sm:justify-end">
          <button
            type="button"
            onClick={() => { onShowFavorites(g); }}
            aria-label={`Ver nombres de las fotos favoritas de ${g.title}`}
            className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-normal break-words rounded-xl border border-rose-500/30 bg-rose-500/10 px-2 py-2 text-center text-xs font-medium leading-tight text-rose-200 hover:bg-rose-500/20 sm:px-3 sm:py-1.5"
          >
            <Heart className="h-3.5 w-3.5" /> Favoritos <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-xs">{g.photos.filter(photo => photo.is_client_favorite).length}</span>
          </button>
          <label className="relative focus-within:ring-2 focus-within:ring-amber-400 inline-flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 whitespace-normal break-words rounded-xl bg-zinc-800 px-2 py-2 text-center text-xs font-medium leading-tight text-white hover:bg-zinc-700 sm:px-3 sm:py-1.5">
            <Upload className="h-3.5 w-3.5" /> Subir
            <input
              type="file"
              multiple
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                uploadWithProgress(g.id, e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          <label className={`${ACCION} relative focus-within:ring-2 focus-within:ring-amber-400 cursor-pointer bg-zinc-800 text-white hover:bg-zinc-700`}>
            <Camera className="h-3.5 w-3.5" /> Cámara
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                uploadWithProgress(g.id, e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          <a
            href={enlaceWhatsApp(g, clientPhone)}
            target="_blank"
            rel="noreferrer"
            aria-label={`Compartir ${g.title} por WhatsApp`}
            className={`${ACCION} bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25`}
          >
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
          </a>
          {driveCfg.connected && driveCfg.enabled && (
            <button
              type="button"
              disabled={syncingDriveId === g.id}
              onClick={async () => {
                setSyncingDriveId(g.id);
                try {
                  await onSyncGalleryDrive(g.id);
                } finally {
                  setSyncingDriveId(null);
                }
              }}
              title="Sincronizar fotos nuevas o borradas desde la carpeta de Google Drive"
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-normal break-words rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2 py-2 text-center text-xs font-medium leading-tight text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 sm:px-2.5 sm:py-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingDriveId === g.id ? 'animate-spin' : ''}`} />
              {syncingDriveId === g.id ? 'Sincronizando...' : 'Sincronizar Drive'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onCopyLink(g.slug)}
            className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-normal rounded-xl bg-zinc-800 px-2 py-2 text-center text-xs font-medium leading-tight text-white hover:bg-zinc-700 sm:px-3 sm:py-1.5"
          >
            {copiedSlug === g.slug ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            Copiar
          </button>
          <a
            href={`/cliente/galeria/${g.slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-normal rounded-xl bg-amber-400 px-2 py-2 text-center text-xs font-semibold leading-tight text-zinc-950 hover:bg-amber-300 sm:px-3 sm:py-1.5"
            aria-label={`Abrir galería ${g.title} ${t('en el área {del|de la:cliente} {cliente}')}`}
          >
            <ExternalLink className="h-3.5 w-3.5" /> Abrir
          </a>
          {g.photos.length > 0 && (
            <button
              type="button"
              onClick={() => toggleExpand(g.id)}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-normal rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-center text-xs font-medium leading-tight text-zinc-200 hover:bg-zinc-800 sm:px-3 sm:py-1.5"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {isExpanded ? 'Ocultar' : 'Fotos'}
              {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeleteGallery(g.id)}
            title="Eliminar galería completa"
            aria-label={`Eliminar galería ${g.title}`}
            className="inline-flex min-h-11 min-w-11 min-w-0 items-center justify-center rounded-xl p-2 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {activeUpload && <AvanceSubida subida={activeUpload} onRetry={() => retryUpload(g.id)} onClose={() => cancelUpload(g.id)} />}

      {/* Inline PIN Editor */}
      {editingPinId === g.id && (
        <EditorPin g={g} editPinVal={editPinVal} setEditPinVal={setEditPinVal} setEditingPinId={setEditingPinId} onUpdateGalleryPin={onUpdateGalleryPin} />
      )}

      {/* Inline Expiry Editor */}
      {editingExpiryId === g.id && (
        <EditorExpiracion
          g={g} editExpiryVal={editExpiryVal} setEditExpiryVal={setEditExpiryVal} editExpiryUnit={editExpiryUnit}
          setEditExpiryUnit={setEditExpiryUnit} setEditingExpiryId={setEditingExpiryId} onUpdateGalleryExpiry={onUpdateGalleryExpiry}
        />
      )}

      {/* Expanded Photos: Compact 1-Column Scrollable List with Individual Delete */}
      {isExpanded && g.photos.length > 0 && <FotosGaleria g={g} onToggleFeatured={onToggleFeatured} onDeletePhoto={onDeletePhoto} />}
    </article>
  );
}
