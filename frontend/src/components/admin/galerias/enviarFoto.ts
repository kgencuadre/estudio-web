import { getAdminToken } from '../../../api';
import { uploadErrorMessage } from './formato';

/** El servidor no admite ese archivo: reintentar no sirve. */
export class FotoRechazada extends Error {}
class SinConexion extends Error {}

const ESPERAS_MS = [1000, 2000, 4000];
const RECHAZO = [413, 415];

export function subirFoto(galleryId: number, file: File, key: string, onProgress: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/admin/galleries/${galleryId}/photos`);
    const token = getAdminToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (ev) => ev.lengthComputable && onProgress(ev.loaded / ev.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      const motivo = uploadErrorMessage(xhr);
      if (RECHAZO.includes(xhr.status)) return reject(new FotoRechazada(motivo));
      reject(xhr.status >= 502 ? new SinConexion(motivo) : new Error(motivo));
    };
    xhr.onerror = () => reject(new SinConexion('Sin conexión: no se pudo subir'));
    const form = new FormData();
    form.append('files', file);
    form.append('upload_keys', key);
    xhr.send(form);
  });
}

/** Ante un corte de red espera y vuelve a probar antes de rendirse. */
export async function conReintentos(enviar: () => Promise<void>, onWait: () => void): Promise<void> {
  for (const espera of ESPERAS_MS) {
    try {
      return await enviar();
    } catch (err) {
      if (!(err instanceof SinConexion)) throw err;
      onWait();
      await new Promise((resolve) => setTimeout(resolve, espera));
    }
  }
  return enviar();
}
