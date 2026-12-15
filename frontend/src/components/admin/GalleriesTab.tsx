import { t } from '../../lib/terms';
import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Gallery } from '../../types';
import { BarraDrive } from './galerias/BarraDrive';
import { DialogoFavoritas } from './galerias/DialogoFavoritas';
import { NuevaGaleria } from './galerias/NuevaGaleria';
import { TarjetaGaleria } from './galerias/TarjetaGaleria';
import type { ExpiryUnit, GalleriesTabProps } from './galerias/tipos';

export type { DriveConfigData, ExpiryUnit } from './galerias/tipos';

export function GalleriesTab({
  galleries,
  clients,
  driveCfg,
  setDriveCfg,
  driveSecret,
  setDriveSecret,
  driveSaved,
  onSaveDriveConfig,
  onConnectDrive,
  onDisconnectDrive,
  onCreateGallery,
  onUpdateGalleryDownloads,
  onPatchGallery,
  onUpdateGalleryExpiry,
  onUpdateGalleryPin,
  onEnsurePortfolio,
  onSyncGalleryDrive,
  subida,
  onToggleFeatured,
  onDeletePhoto,
  onDeleteGallery,
  copiedSlug,
  onCopyLink,
}: GalleriesTabProps) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'expiring' | 'drive' | 'local'>('all');
  const [expandedGalleries, setExpandedGalleries] = useState<Record<number, boolean>>({});
  const [editingExpiryId, setEditingExpiryId] = useState<number | null>(null);
  const [editExpiryVal, setEditExpiryVal] = useState('30');
  const [editExpiryUnit, setEditExpiryUnit] = useState<ExpiryUnit>('days');
  const [editingPinId, setEditingPinId] = useState<number | null>(null);
  const [editPinVal, setEditPinVal] = useState('');
  const [dragOverId, setDragOverId] = useState<number | null>(null);
  const [syncingDriveId, setSyncingDriveId] = useState<number | null>(null);
  const { uploads, uploadWithProgress, retryUpload, cancelUpload } = subida;
  const [downloadSavingId, setDownloadSavingId] = useState<number | null>(null);
  const [favoritesGallery, setFavoritesGallery] = useState<Gallery | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const filteredGalleries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return galleries.filter((g) => {
      if (q) {
        const hay = `${g.title} ${g.client_name || ''} ${g.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterMode === 'expiring' && !g.expires_at) return false;
      if (filterMode === 'drive' && !g.photos.some((p) => p.storage_type === 'drive')) return false;
      if (filterMode === 'local' && !g.photos.some((p) => p.storage_type !== 'drive')) return false;
      return true;
    });
  }, [galleries, search, filterMode]);

  const toggleExpand = (id: number) => {
    setExpandedGalleries((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-5">
      <BarraDrive
        driveCfg={driveCfg} setDriveCfg={setDriveCfg} driveSecret={driveSecret} setDriveSecret={setDriveSecret}
        driveSaved={driveSaved} onSaveDriveConfig={onSaveDriveConfig} onConnectDrive={onConnectDrive} onDisconnectDrive={onDisconnectDrive}
      />

      <NuevaGaleria
        clients={clients} onCreateGallery={onCreateGallery} onEnsurePortfolio={onEnsurePortfolio}
        setExpandedGalleries={setExpandedGalleries} setSearch={setSearch}
      />

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Buscar galería por título, {cliente} o enlace...')}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 min-h-11 py-2 pr-12 pl-9 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Borrar búsqueda"
              className="absolute top-1/2 right-0 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { id: 'all', label: `Todas (${galleries.length})` },
            { id: 'expiring', label: 'Con cronómetro' },
            { id: 'drive', label: 'En Drive' },
            { id: 'local', label: 'Local' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id as typeof filterMode)}
              className={`min-h-11 rounded-lg px-3 py-1.5 font-medium transition ${
                filterMode === f.id
                  ? 'bg-amber-400 text-zinc-950'
                  : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Galleries List (Compact by default, 1-column scrollable photos when expanded) */}
      {filteredGalleries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 py-14 text-center text-sm text-zinc-500">
          {galleries.length === 0
            ? 'Todavía no tienes galerías creadas.'
            : 'No hay galerías que coincidan con tu búsqueda.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGalleries.map((g) => (
            <TarjetaGaleria
              key={g.id}
              g={g} nowMs={nowMs} isExpanded={!!expandedGalleries[g.id]} toggleExpand={toggleExpand}
              isDragging={dragOverId === g.id} setDragOverId={setDragOverId}
              uploads={uploads} uploadWithProgress={uploadWithProgress} retryUpload={retryUpload} cancelUpload={cancelUpload}
              clientPhone={clients.find((c) => c.id === g.client_id)?.phone ?? ''}
              driveCfg={driveCfg} syncingDriveId={syncingDriveId} setSyncingDriveId={setSyncingDriveId}
              downloadSavingId={downloadSavingId} setDownloadSavingId={setDownloadSavingId}
              editingPinId={editingPinId} setEditingPinId={setEditingPinId} editPinVal={editPinVal} setEditPinVal={setEditPinVal}
              editingExpiryId={editingExpiryId} setEditingExpiryId={setEditingExpiryId} editExpiryVal={editExpiryVal}
              setEditExpiryVal={setEditExpiryVal} editExpiryUnit={editExpiryUnit} setEditExpiryUnit={setEditExpiryUnit}
              onShowFavorites={setFavoritesGallery} onUpdateGalleryDownloads={onUpdateGalleryDownloads} onPatchGallery={onPatchGallery}
              onUpdateGalleryExpiry={onUpdateGalleryExpiry} onUpdateGalleryPin={onUpdateGalleryPin}
              onSyncGalleryDrive={onSyncGalleryDrive} onToggleFeatured={onToggleFeatured} onDeletePhoto={onDeletePhoto}
              onDeleteGallery={onDeleteGallery} copiedSlug={copiedSlug} onCopyLink={onCopyLink}
            />
          ))}
        </div>
      )}

      {favoritesGallery && <DialogoFavoritas favoritesGallery={favoritesGallery} onClose={() => setFavoritesGallery(null)} />}
    </div>
  );
}
