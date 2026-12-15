import type React from 'react';
import type { useSubida } from './useSubida';
import type { Client, Gallery } from '../../../types';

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

export interface GalleriesTabProps {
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
    included_favorites?: number;
    extra_photo_price?: number;
    require_full_payment?: boolean;
    watermark_text?: string;
  }) => Promise<void>;
  onUpdateGalleryDownloads: (galleryId: number, allowDownload: boolean) => Promise<void>;
  onPatchGallery?: (galleryId: number, patch: Record<string, unknown>, toast?: string) => Promise<void>;
  onUpdateGalleryExpiry: (
    galleryId: number,
    expiresValue: number | null,
    expiresUnit: ExpiryUnit,
    clearExpiration?: boolean
  ) => Promise<void>;
  onUpdateGalleryPin: (galleryId: number, accessPin: string) => Promise<void>;
  onEnsurePortfolio: () => Promise<number>;
  onSyncGalleryDrive: (galleryId: number) => Promise<void>;
  subida: ReturnType<typeof useSubida>;
  onToggleFeatured: (photoId: number) => Promise<void>;
  onDeletePhoto: (photoId: number) => Promise<void>;
  onDeleteGallery: (galleryId: number) => Promise<void>;
  copiedSlug: string;
  onCopyLink: (slug: string) => void;
}
