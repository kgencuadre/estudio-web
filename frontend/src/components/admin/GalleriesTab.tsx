import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Copy,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getAdminToken } from '../../api';
import type { Client, Gallery } from '../../types';

/** El motivo que da el servidor; si no viene, al menos el código. */
function uploadErrorMessage(xhr: XMLHttpRequest): string {
  try {
    const detail: unknown = JSON.parse(xhr.responseText).detail;
    if (typeof detail === 'string' && detail) return detail;
  } catch {
    // La respuesta no era JSON (por ejemplo, un corte del servidor intermedio).
  }
  return `Error HTTP ${xhr.status}`;
}

export interface DriveConfigData {
  enabled: boolean;
  connected: boolean;
  connected_email: string;
  client_id: string;
  has_client_secret: boolean;
  root_folder_id: string;
  last_error: string;
}

export type ExpiryUnit = '' | 'days' | 'months' | 'years';

interface GalleriesTabProps {
  galleries: Gallery[];
  clients: Client[];
  driveCfg: DriveConfigData;
  setDriveCfg: (cfg: DriveConfigData) => void;
  driveSecret: string;
  setDriveSecret: (val: string) => void;
  driveSaved: boolean;
  onSaveDriveConfig: (e: React.FormEvent) => Promise<void>;
  onConnectDrive: () => Promise<void>;
  onDisconnectDrive: () => Promise<void>;
  onCreateGallery: (payload: {
    title: string;
    client_id: number | null;
    event_date: string;
    access_pin: string;
    expires_value: number | null;
    expires_unit: ExpiryUnit;
    allow_download: boolean;
  }) => Promise<void>;
  onUpdateGalleryDownloads: (galleryId: number, allowDownload: boolean) => Promise<void>;
  onUpdateGalleryExpiry: (
    galleryId: number,
    expiresValue: number | null,
    expiresUnit: ExpiryUnit,
    clearExpiration?: boolean
  ) => Promise<void>;
  onUpdateGalleryPin: (galleryId: number, accessPin: string) => Promise<void>;
  onEnsurePortfolio: () => Promise<number>;
  onSyncGalleryDrive: (galleryId: number) => Promise<void>;
  onRefresh: () => Promise<void>;
  onToggleFeatured: (photoId: number) => Promise<void>;
  onDeletePhoto: (photoId: number) => Promise<void>;
  onDeleteGallery: (galleryId: number) => Promise<void>;
  copiedSlug: string;
  onCopyLink: (slug: string) => void;
}

function formatCountdown(expiresAt: string, nowMs: number): { text: string; urgent: boolean; expired: boolean } {
  const diff = new Date(expiresAt).getTime() - nowMs;
  if (diff <= 0) return { text: 'Expirada (eliminando...)', urgent: true, expired: true };

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days >= 365) {
    const years = Math.floor(days / 365);
    const remMonths = Math.floor((days % 365) / 30);
    return {
      text: remMonths > 0 ? `${years}a ${remMonths}m` : `${years} ${years === 1 ? 'año' : 'años'}`,
      urgent: false,
      expired: false,
    };
  }
  if (days >= 30) {
    const months = Math.floor(days / 30);
    const remDays = days % 30;
    return {
      text: remDays > 0 ? `${months}m ${remDays}d` : `${months} ${months === 1 ? 'mes' : 'meses'}`,
      urgent: false,
      expired: false,
    };
  }
  if (days >= 1) {
    return { text: `${days}d ${hours}h ${mins}m`, urgent: days <= 3, expired: false };
  }
  return {
    text: `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`,
    urgent: true,
    expired: false,
  };
}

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
  onUpdateGalleryExpiry,
  onUpdateGalleryPin,
  onEnsurePortfolio,
  onSyncGalleryDrive,
  onRefresh,
  onToggleFeatured,
  onDeletePhoto,
  onDeleteGallery,
  copiedSlug,
  onCopyLink,
}: GalleriesTabProps) {
  const [driveOpen, setDriveOpen] = useState(!driveCfg.connected);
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
  const [uploadState, setUploadState] = useState<{
    galleryId: number;
    done: number;
    total: number;
    percent: number;
    error?: string;
  } | null>(null);

  const [form, setForm] = useState({
    title: '',
    client_id: '',
    event_date: '',
    access_pin: '',
    expires_value: '',
    expires_unit: '' as ExpiryUnit,
    allow_download: true,
  });
  const [downloadSavingId, setDownloadSavingId] = useState<number | null>(null);
  const [favoritesGallery, setFavoritesGallery] = useState<Gallery | null>(null);
  const [favoritesCopied, setFavoritesCopied] = useState(false);
  const [favoritesCopyError, setFavoritesCopyError] = useState('');

  const favoritesText = (favoritesGallery?.photos || [])
    .filter((photo) => photo.is_client_favorite)
    .map((photo) => (photo.original_name || photo.filename).replace(/\.[^.]+$/, ''))
    .join(', ');

  const copyFavorites = async () => {
    try {
      await navigator.clipboard.writeText(favoritesText);
      setFavoritesCopied(true);
      setFavoritesCopyError('');
      window.setTimeout(() => setFavoritesCopied(false), 2200);
    } catch {
      setFavoritesCopyError('No se pudo copiar automáticamente. Selecciona el texto y cópialo manualmente.');
    }
  };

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

  const uploadWithProgress = async (galleryId: number, fileList: FileList | File[] | null) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    const total = files.length;
    const token = getAdminToken();
    const BATCH_SIZE = 3;
    setUploadState({ galleryId, done: 0, total, percent: 0 });

    try {
      for (let i = 0; i < total; i += BATCH_SIZE) {
        const batch = files.slice(i, i + BATCH_SIZE);
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `/api/admin/galleries/${galleryId}/photos`);
          if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
          xhr.upload.onprogress = (ev) => {
            if (!ev.lengthComputable) return;
            const batchFraction = ev.loaded / ev.total;
            const overall = Math.min(99, Math.round(((i + batch.length * batchFraction) / total) * 100));
            setUploadState({ galleryId, done: i, total, percent: overall });
          };
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              const finished = Math.min(total, i + batch.length);
              setUploadState({
                galleryId,
                done: finished,
                total,
                percent: Math.round((finished / total) * 100),
              });
              resolve();
            } else {
              reject(new Error(uploadErrorMessage(xhr)));
            }
          };
          xhr.onerror = () => reject(new Error('Error de red al subir fotos'));
          const fd = new FormData();
          batch.forEach((f) => fd.append('files', f));
          xhr.send(fd);
        });
      }
      await onRefresh();
      setTimeout(() => setUploadState(null), 1500);
    } catch (err) {
      setUploadState({
        galleryId,
        done: 0,
        total,
        percent: 0,
        error: err instanceof Error ? err.message : 'Error subiendo fotos',
      });
    }
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    await onCreateGallery({
      title: form.title.trim(),
      client_id: form.client_id ? Number(form.client_id) : null,
      event_date: form.event_date,
      access_pin: form.access_pin.trim(),
      expires_value: form.expires_unit && form.expires_value ? Number(form.expires_value) : null,
      expires_unit: form.expires_unit,
      allow_download: form.allow_download,
    });
    setForm({ title: '', client_id: '', event_date: '', access_pin: '', expires_value: '', expires_unit: '', allow_download: true });
  };

  return (
    <div className="space-y-5">
      {/* Google Drive Compact Bar / Settings */}
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                driveCfg.connected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              <Cloud className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">
                {driveCfg.connected
                  ? `Google Drive conectado (${driveCfg.connected_email || 'activo'})`
                  : 'Almacenamiento local (Google Drive sin conectar)'}
              </p>
              <p className="text-[11px] text-zinc-400">
                {driveCfg.connected && driveCfg.enabled
                  ? 'Las fotos nuevas se suben a Drive y se muestran por proxy privado en tu web.'
                  : 'Las fotos se guardan en disco local del servidor.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {driveSaved && <span className="text-xs font-semibold text-emerald-400">✓ Guardado</span>}
            <button
              type="button"
              onClick={() => setDriveOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {driveOpen ? 'Ocultar Drive' : 'Configurar Drive'}
            </button>
          </div>
        </div>

        {driveOpen && (
          <form onSubmit={onSaveDriveConfig} className="space-y-3 border-t border-zinc-800/80 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={driveCfg.client_id}
                onChange={(e) => setDriveCfg({ ...driveCfg, client_id: e.target.value })}
                placeholder="Google OAuth Client ID"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
              />
              <input
                type="password"
                autoComplete="off"
                value={driveSecret}
                onChange={(e) => setDriveSecret(e.target.value)}
                placeholder={driveCfg.has_client_secret ? 'Client Secret guardado (dejar vacío para mantener)' : 'Google OAuth Client Secret'}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
              />
              <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200">
                <input
                  type="checkbox"
                  checked={driveCfg.enabled}
                  onChange={(e) => setDriveCfg({ ...driveCfg, enabled: e.target.checked })}
                />
                Subir nuevas fotos a Google Drive
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-zinc-400">
              <span>
                URI autorizada: <code className="text-amber-300">{window.location.origin}/api/admin/drive/callback</code>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700"
                >
                  Guardar Credenciales
                </button>
                {!driveCfg.connected ? (
                  <button
                    type="button"
                    onClick={onConnectDrive}
                    className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
                  >
                    Conectar con Google Drive
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onDisconnectDrive}
                    className="rounded-xl border border-red-500/40 px-3.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/10"
                  >
                    Desconectar Drive
                  </button>
                )}
              </div>
            </div>
            {driveCfg.last_error && <p className="text-xs text-red-400">Error Drive: {driveCfg.last_error}</p>}
          </form>
        )}
      </div>

      {/* Create Gallery Form */}
      <form
        onSubmit={handleSubmitCreate}
        className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Nueva Galería</h3>
          <span className="text-[11px] text-zinc-500">El cronómetro elimina la galería y sus fotos al vencer</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            required
            type="text"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Título (ej. Cumpleaños Sofía)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
          <select
            value={form.client_id}
            onChange={(e) => setForm({ ...form, client_id: e.target.value })}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          >
            <option value="">Sin cliente asignado</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={form.event_date}
            onChange={(e) => setForm({ ...form, event_date: e.target.value })}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
          <input
            type="text"
            inputMode="numeric"
            maxLength={20}
            value={form.access_pin}
            onChange={(e) => setForm({ ...form, access_pin: e.target.value })}
            placeholder="PIN opcional (ej. 1234)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
          <div className="flex gap-1.5">
            <select
              value={form.expires_unit}
              onChange={(e) => {
                const u = e.target.value as ExpiryUnit;
                setForm({
                  ...form,
                  expires_unit: u,
                  expires_value: u && !form.expires_value ? (u === 'days' ? '30' : u === 'months' ? '3' : '1') : form.expires_value,
                });
              }}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
            >
              <option value="">Sin expiración</option>
              <option value="days">Días</option>
              <option value="months">Meses</option>
              <option value="years">Años</option>
            </select>
            {form.expires_unit && (
              <input
                type="number"
                min={1}
                max={365}
                value={form.expires_value}
                onChange={(e) => setForm({ ...form, expires_value: e.target.value })}
                placeholder="Cant."
                className="w-20 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
              />
            )}
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
          >
            <Plus className="h-4 w-4" /> Crear Galería
          </button>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={form.allow_download} onChange={e => setForm({ ...form, allow_download: e.target.checked })} className="h-4 w-4 accent-amber-400" />
          Permitir que los clientes descarguen las fotos
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5 text-xs">
          <span className="text-zinc-400">
            ¿Quieres subir fotos directamente a la web pública? Usa la galería permanente del portafolio y marca ★ en las fotos.
          </span>
          <button
            type="button"
            onClick={async () => {
              const id = await onEnsurePortfolio();
              setExpandedGalleries((prev) => ({ ...prev, [id]: true }));
              setSearch('Portafolio');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 font-semibold text-amber-300 hover:bg-amber-400/20"
          >
            <Sparkles className="h-3.5 w-3.5" /> Abrir Galería de Portafolio
          </button>
        </div>
      </form>

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar galería por título, cliente o enlace..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pr-8 pl-9 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-500 hover:text-white"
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
              className={`rounded-lg px-3 py-1.5 font-medium transition ${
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
          {filteredGalleries.map((g) => {
            const isExpanded = !!expandedGalleries[g.id];
            const countdown = g.expires_at ? formatCountdown(g.expires_at, nowMs) : null;
            const isDragging = dragOverId === g.id;
            const activeUpload = uploadState?.galleryId === g.id ? uploadState : null;

            return (
              <div
                key={g.id}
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
                      <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                        {g.photos.length} {g.photos.length === 1 ? 'foto' : 'fotos'}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-950/70 px-2.5 py-1 text-[11px] font-medium text-zinc-200">
                        <input type="checkbox" checked={g.allow_download} disabled={downloadSavingId === g.id} onChange={async e => { const enabled = e.target.checked; setDownloadSavingId(g.id); try { await onUpdateGalleryDownloads(g.id, enabled); } finally { setDownloadSavingId(null); } }} className="h-3.5 w-3.5 accent-amber-400" />
                        {downloadSavingId === g.id ? 'Guardando…' : 'Permitir descargas'}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPinId(editingPinId === g.id ? null : g.id);
                          setEditPinVal(g.access_pin || '');
                        }}
                        title="Configurar PIN de acceso"
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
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
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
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
                          className="inline-flex items-center gap-1 rounded-full bg-zinc-800/80 px-2.5 py-0.5 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                        >
                          <Timer className="h-3 w-3" /> Sin expiración
                        </button>
                      )}
                    </div>
                    <p className="mt-1 truncate text-xs text-zinc-400">
                      {g.client_name ? `Cliente: ${g.client_name} • ` : ''}
                      {g.event_date ? `${g.event_date} • ` : ''}
                      <code className="text-amber-300/90">/cliente/galeria/{g.slug}</code>
                    </p>
                  </div>

                  <div className="grid min-w-0 grid-cols-2 items-stretch gap-1.5 sm:flex sm:flex-wrap sm:justify-end">
                    <button
                      type="button"
                      onClick={() => { setFavoritesGallery(g); setFavoritesCopied(false); setFavoritesCopyError(''); }}
                      aria-label={`Ver nombres de las fotos favoritas de ${g.title}`}
                      className="inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-normal break-words rounded-xl border border-rose-500/30 bg-rose-500/10 px-2 py-2 text-center text-xs font-medium leading-tight text-rose-200 hover:bg-rose-500/20 sm:px-3 sm:py-1.5"
                    >
                      <Heart className="h-3.5 w-3.5" /> Favoritos <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px]">{g.photos.filter(photo => photo.is_client_favorite).length}</span>
                    </button>
                    <label className="inline-flex min-w-0 cursor-pointer items-center justify-center gap-1.5 whitespace-normal break-words rounded-xl bg-zinc-800 px-2 py-2 text-center text-xs font-medium leading-tight text-white hover:bg-zinc-700 sm:px-3 sm:py-1.5">
                      <Upload className="h-3.5 w-3.5" /> Subir
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          uploadWithProgress(g.id, e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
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
                        className="inline-flex min-w-0 items-center justify-center gap-1 whitespace-normal break-words rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2 py-2 text-center text-xs font-medium leading-tight text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 sm:px-2.5 sm:py-1.5"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${syncingDriveId === g.id ? 'animate-spin' : ''}`} />
                        {syncingDriveId === g.id ? 'Sincronizando...' : 'Sincronizar Drive'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onCopyLink(g.slug)}
                      className="inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-normal rounded-xl bg-zinc-800 px-2 py-2 text-center text-xs font-medium leading-tight text-white hover:bg-zinc-700 sm:px-3 sm:py-1.5"
                    >
                      {copiedSlug === g.slug ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      Copiar
                    </button>
                    <a
                      href={`/cliente/galeria/${g.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-normal rounded-xl bg-amber-400 px-2 py-2 text-center text-xs font-semibold leading-tight text-zinc-950 hover:bg-amber-300 sm:px-3 sm:py-1.5"
                      aria-label={`Abrir galería ${g.title} en el área del cliente`}
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Abrir
                    </a>
                    {g.photos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleExpand(g.id)}
                        className="inline-flex min-w-0 items-center justify-center gap-1 whitespace-normal rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-center text-xs font-medium leading-tight text-zinc-200 hover:bg-zinc-800 sm:px-3 sm:py-1.5"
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
                      className="inline-flex min-h-10 min-w-0 items-center justify-center rounded-xl p-2 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Upload Progress Bar / Drag & Drop hint */}
                {activeUpload && (
                  <div className="border-t border-zinc-800/80 bg-zinc-950/70 px-4 py-2.5">
                    {activeUpload.error ? (
                      <div className="flex items-center justify-between text-xs text-red-400">
                        <span>{activeUpload.error}</span>
                        <button type="button" onClick={() => setUploadState(null)} className="underline">
                          Cerrar
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-zinc-200">
                            Subiendo {activeUpload.done} de {activeUpload.total} fotos...
                          </span>
                          <span className="font-bold text-amber-400">{activeUpload.percent}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-amber-400 transition-all duration-300"
                            style={{ width: `${activeUpload.percent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Inline PIN Editor */}
                {editingPinId === g.id && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 bg-zinc-950/60 px-4 py-2.5 text-xs">
                    <span className="font-medium text-zinc-300">PIN de acceso:</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={20}
                      value={editPinVal}
                      onChange={(e) => setEditPinVal(e.target.value)}
                      placeholder="Ej. 1234"
                      className="w-28 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await onUpdateGalleryPin(g.id, editPinVal.trim());
                        setEditingPinId(null);
                      }}
                      className="rounded-lg bg-amber-400 px-3 py-1 font-semibold text-zinc-950 hover:bg-amber-300"
                    >
                      Guardar PIN
                    </button>
                    {g.has_pin && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdateGalleryPin(g.id, '');
                          setEditingPinId(null);
                        }}
                        className="rounded-lg border border-zinc-700 px-3 py-1 text-zinc-300 hover:bg-zinc-800"
                      >
                        Quitar PIN
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingPinId(null)}
                      className="ml-auto text-zinc-500 hover:text-white"
                    >
                      Cerrar
                    </button>
                  </div>
                )}

                {/* Inline Expiry Editor */}
                {editingExpiryId === g.id && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 bg-zinc-950/60 px-4 py-2.5 text-xs">
                    <span className="font-medium text-zinc-300">Auto-eliminar en:</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={editExpiryVal}
                      onChange={(e) => setEditExpiryVal(e.target.value)}
                      className="w-16 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-white"
                    />
                    <select
                      value={editExpiryUnit}
                      onChange={(e) => setEditExpiryUnit(e.target.value as ExpiryUnit)}
                      className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-white"
                    >
                      <option value="days">Días</option>
                      <option value="months">Meses</option>
                      <option value="years">Años</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        await onUpdateGalleryExpiry(g.id, Number(editExpiryVal || 1), editExpiryUnit, false);
                        setEditingExpiryId(null);
                      }}
                      className="rounded-lg bg-amber-400 px-3 py-1 font-semibold text-zinc-950 hover:bg-amber-300"
                    >
                      Aplicar
                    </button>
                    {g.expires_at && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdateGalleryExpiry(g.id, null, '', true);
                          setEditingExpiryId(null);
                        }}
                        className="rounded-lg border border-zinc-700 px-3 py-1 text-zinc-300 hover:bg-zinc-800"
                      >
                        Quitar cronómetro
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingExpiryId(null)}
                      className="ml-auto text-zinc-500 hover:text-white"
                    >
                      Cerrar
                    </button>
                  </div>
                )}

                {/* Expanded Photos: Compact 1-Column Scrollable List with Individual Delete */}
                {isExpanded && g.photos.length > 0 && (
                  <div className="max-h-72 divide-y divide-zinc-800/70 overflow-y-auto border-t border-zinc-800/80 bg-zinc-950/60">
                    {g.photos.map((ph, idx) => (
                      <div
                        key={ph.id}
                        className="flex items-center justify-between gap-3 px-4 py-2 transition hover:bg-zinc-900/70"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-5 text-right text-[11px] text-zinc-500">{idx + 1}</span>
                          <img
                            src={ph.url}
                            alt={ph.original_name}
                            className="h-11 w-11 shrink-0 rounded-lg border border-zinc-800 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-zinc-200">{ph.original_name || ph.filename}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span className="inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                                {ph.storage_type === 'drive' ? 'Google Drive' : 'Disco Local'}
                              </span>
                              {ph.is_client_favorite && (
                                <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                                  <Heart className="h-2.5 w-2.5 fill-current" /> Favorita del cliente
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleFeatured(ph.id)}
                            title={ph.is_portfolio_featured ? 'Quitar del portafolio público' : 'Destacar en portafolio público'}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                              ph.is_portfolio_featured
                                ? 'bg-amber-400 text-zinc-950'
                                : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-amber-300'
                            }`}
                          >
                            <Star className={`h-3.5 w-3.5 ${ph.is_portfolio_featured ? 'fill-current' : ''}`} />
                            <span>{ph.is_portfolio_featured ? 'En Web' : 'Portafolio'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePhoto(ph.id)}
                            title="Eliminar esta foto"
                            className="rounded-lg bg-zinc-900 p-1.5 text-zinc-400 transition hover:bg-red-500/15 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {favoritesGallery && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onKeyDown={(event) => { if (event.key === 'Escape') setFavoritesGallery(null); }} onMouseDown={(event) => { if (event.target === event.currentTarget) setFavoritesGallery(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="gallery-favorites-title" className="w-full max-w-xl rounded-2xl border border-zinc-700 bg-zinc-900 p-5 text-zinc-100 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-300">Favoritos de la galería</p>
                <h2 id="gallery-favorites-title" className="mt-1 text-lg font-semibold text-white">{favoritesGallery.title}</h2>
              </div>
              <button type="button" onClick={() => setFavoritesGallery(null)} aria-label="Cerrar favoritos" className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white"> <X className="h-5 w-5" /></button>
            </div>
            <label htmlFor="gallery-favorite-names" className="mt-5 block text-sm font-medium text-zinc-200">Nombres separados por comas</label>
            <textarea id="gallery-favorite-names" autoFocus readOnly value={favoritesText} rows={4} placeholder="Aún no hay fotos favoritas en esta galería." className="mt-2 w-full resize-y rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-3 font-mono text-sm leading-6 text-white placeholder:text-zinc-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400" />
            {favoritesCopyError && <p role="alert" className="mt-2 text-sm text-amber-200">{favoritesCopyError}</p>}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setFavoritesGallery(null)} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800">Cerrar</button>
              <button type="button" onClick={copyFavorites} disabled={!favoritesText} className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50">
                {favoritesCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {favoritesCopied ? 'Copiado' : 'Copiar texto'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
