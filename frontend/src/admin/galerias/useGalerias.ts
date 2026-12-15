import { useState } from 'react';
import { apiFetch } from '../../api';
import type { DriveConfigData, ExpiryUnit } from '../../components/admin/GalleriesTab';
import type { Gallery } from '../../types';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';

export function useGalerias(datos: Datos, avisos: Avisos) {
  const { galleries, driveCfg, setDriveCfg, loadAll, refreshDashboard, refreshGalleries } = datos;
  const { showToast, runAction } = avisos;
  const [driveSecret, setDriveSecret] = useState('');
  const [driveSaved, setDriveSaved] = useState(false);

  const [copiedSlug, setCopiedSlug] = useState('');

  const copyGalleryLink = (slug: string) => {
    const url = `${window.location.origin}/cliente/galeria/${slug}`;
    navigator.clipboard.writeText(url);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(''), 2000);
  };

  const handleCreateGallery = async (payload: {
    title: string;
    client_id: number | null;
    event_date: string;
    access_pin: string;
    expires_value: number | null;
    expires_unit: ExpiryUnit;
    allow_download: boolean;
    included_favorites?: number;
    extra_photo_price?: number;
    require_full_payment?: boolean;
    watermark_text?: string;
  }) => {
    await runAction(async () => {
      await apiFetch(
        '/api/admin/galleries',
        {
          method: 'POST',
          body: JSON.stringify({
            client_id: payload.client_id,
            title: payload.title,
            event_date: payload.event_date,
            allow_download: payload.allow_download,
            is_public: true,
            access_pin: payload.access_pin || null,
            expires_value: payload.expires_value,
            expires_unit: payload.expires_unit || null,
            included_favorites: payload.included_favorites ?? 0,
            extra_photo_price: payload.extra_photo_price ?? 0,
            require_full_payment: payload.require_full_payment ?? false,
            watermark_text: payload.watermark_text ?? '',
          }),
        },
        true
      );
      await Promise.all([refreshGalleries(), refreshDashboard()]);
    }, 'Galería creada');
  };

  const handlePatchGallery = async (galleryId: number, patch: Record<string, unknown>, toast = 'Galería actualizada') => {
    await runAction(async () => {
      await apiFetch(`/api/admin/galleries/${galleryId}`, { method: 'PATCH', body: JSON.stringify(patch) }, true);
      await refreshGalleries();
    }, toast);
  };

  const handleUpdateGalleryDownloads = async (galleryId: number, allowDownload: boolean) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/galleries/${galleryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ allow_download: allowDownload }),
      }, true);
      await refreshGalleries();
    }, allowDownload ? 'Descargas habilitadas' : 'Descargas deshabilitadas');
  };

  const handleUpdateGalleryExpiry = async (
    galleryId: number,
    expiresValue: number | null,
    expiresUnit: ExpiryUnit,
    clearExpiration = false
  ) => {
    await runAction(async () => {
      await apiFetch(
        `/api/admin/galleries/${galleryId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            expires_value: expiresValue,
            expires_unit: expiresUnit || null,
            clear_expiration: clearExpiration,
          }),
        },
        true
      );
      await refreshGalleries();
    }, clearExpiration ? 'Cronómetro eliminado' : 'Cronómetro actualizado');
  };

  const handleUpdateGalleryPin = async (galleryId: number, accessPin: string) => {
    await runAction(async () => {
      await apiFetch(
        `/api/admin/galleries/${galleryId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ access_pin: accessPin }),
        },
        true
      );
      await refreshGalleries();
    }, accessPin ? 'PIN actualizado' : 'PIN eliminado');
  };

  const handleToggleFeatured = async (photoId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/photos/${photoId}/toggle-featured`, { method: 'PATCH' }, true);
      await refreshGalleries();
    });
  };

  const handleDeletePhoto = async (photoId: number) => {
    if (!confirm('¿Eliminar esta foto de la galería?')) return;
    await runAction(async () => {
      await apiFetch(`/api/admin/photos/${photoId}`, { method: 'DELETE' }, true);
      await refreshGalleries();
    }, 'Foto eliminada');
  };

  const handleDeleteGallery = async (id: number) => {
    if (!confirm('¿Eliminar galería y todas sus fotos?')) return;
    await runAction(async () => {
      await apiFetch(`/api/admin/galleries/${id}`, { method: 'DELETE' }, true);
      await Promise.all([refreshGalleries(), refreshDashboard()]);
    }, 'Galería eliminada');
  };

  const handleEnsurePortfolio = async (): Promise<number> => {
    const gal = await apiFetch<Gallery>('/api/admin/portfolio/ensure', { method: 'POST' }, true);
    await refreshGalleries();
    return gal.id;
  };

  const handleSyncGalleryDrive = async (galleryId: number) => {
    await runAction(async () => {
      const res = await apiFetch<{ added: number; removed: number; total: number }>(
        `/api/admin/galleries/${galleryId}/sync-drive`,
        { method: 'POST' },
        true
      );
      await refreshGalleries();
      showToast('success', `Drive sincronizado: +${res.added} nuevas, -${res.removed} quitadas (${res.total} total)`);
    });
  };

  const handleSaveDriveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await apiFetch<DriveConfigData>(
      '/api/admin/drive-config',
      {
        method: 'PUT',
        body: JSON.stringify({
          client_id: driveCfg.client_id,
          client_secret: driveSecret.trim() ? driveSecret.trim() : null,
          root_folder_id: driveCfg.root_folder_id,
          enabled: driveCfg.enabled,
        }),
      },
      true
    );
    setDriveCfg(updated);
    setDriveSecret('');
    setDriveSaved(true);
    setTimeout(() => setDriveSaved(false), 3000);
  };

  const handleConnectDrive = async () => {
    try {
      const res = await apiFetch<{ auth_url: string }>('/api/admin/drive/auth-url', {}, true);
      window.open(res.auth_url, '_blank', 'width=540,height=650');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Guarda primero el Client ID y Client Secret');
    }
  };

  const handleDisconnectDrive = async () => {
    await apiFetch('/api/admin/drive/disconnect', { method: 'POST' }, true);
    loadAll();
  };

  return {
    driveSecret, setDriveSecret, driveSaved, copiedSlug, copyGalleryLink, handleCreateGallery, handleUpdateGalleryDownloads,
    handlePatchGallery, handleUpdateGalleryExpiry, handleUpdateGalleryPin, handleToggleFeatured, handleDeletePhoto, handleDeleteGallery,
    handleEnsurePortfolio, handleSyncGalleryDrive, handleSaveDriveConfig, handleConnectDrive, handleDisconnectDrive,
  };
}

export type Galerias = ReturnType<typeof useGalerias>;
