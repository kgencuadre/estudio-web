import { useState } from 'react';
import { getAdminToken } from '../../../api';
import { uploadErrorMessage } from './formato';

export function useSubida(onRefresh: () => unknown) {
  const [uploadState, setUploadState] = useState<{
    galleryId: number;
    done: number;
    total: number;
    percent: number;
    error?: string;
  } | null>(null);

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

  return { uploadState, setUploadState, uploadWithProgress };
}
