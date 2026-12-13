import { useRef, useState } from 'react';
import { conReintentos, FotoRechazada, subirFoto } from './enviarFoto';

export interface Subida {
  done: number;
  total: number;
  percent: number;
  /** La red se cortó y se está por probar de nuevo. */
  waiting?: boolean;
  finished?: boolean;
  error?: string;
  rejected?: string;
}

interface Pendiente { file: File; key: string }

const OCULTAR_MS = 6000;
// La llave permite reenviar sin duplicar. randomUUID no existe sin HTTPS (celular en la red local).
const nuevaLlave = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function useSubida(onRefresh: () => unknown) {
  const [uploads, setUploads] = useState<Record<number, Subida>>({});
  const colas = useRef(new Map<number, Pendiente[]>());
  const totales = useRef(new Map<number, number>());
  const activas = useRef(new Set<number>());

  const mostrar = (galleryId: number, subida: Subida | null) =>
    setUploads((prev) => {
      const { [galleryId]: _anterior, ...resto } = prev;
      return subida ? { ...resto, [galleryId]: subida } : resto;
    });

  const procesar = async (galleryId: number) => {
    if (activas.current.has(galleryId)) return;
    activas.current.add(galleryId);
    let rejected = '';
    const estado = (extra: Partial<Subida> = {}, fraction = 0): Subida => {
      const total = totales.current.get(galleryId) ?? 0;
      const done = total - (colas.current.get(galleryId)?.length ?? 0);
      return { done, total, percent: total ? Math.round(((done + fraction) / total) * 100) : 0, rejected, ...extra };
    };
    try {
      for (let next = colas.current.get(galleryId)?.[0]; next; next = colas.current.get(galleryId)?.[0]) {
        const { file, key } = next;
        mostrar(galleryId, estado());
        try {
          await conReintentos(
            () => subirFoto(galleryId, file, key, (fraction) => mostrar(galleryId, estado({}, fraction))),
            () => mostrar(galleryId, estado({ waiting: true })),
          );
        } catch (err) {
          if (!(err instanceof FotoRechazada)) throw err;
          rejected = err.message;
        }
        colas.current.set(galleryId, (colas.current.get(galleryId) ?? []).slice(1));
      }
      mostrar(galleryId, estado({ finished: true }));
      totales.current.delete(galleryId);
      if (!rejected) setTimeout(() => !activas.current.has(galleryId) && mostrar(galleryId, null), OCULTAR_MS);
    } catch (err) {
      mostrar(galleryId, estado({ error: err instanceof Error ? err.message : 'Error subiendo fotos' }));
    } finally {
      activas.current.delete(galleryId);
      await onRefresh();
    }
  };

  const uploadWithProgress = (galleryId: number, fileList: FileList | File[] | null) => {
    const nuevas = Array.from(fileList || [])
      .filter((f) => f.type.startsWith('image/'))
      .map((file) => ({ file, key: nuevaLlave() }));
    if (nuevas.length === 0) return;
    colas.current.set(galleryId, [...(colas.current.get(galleryId) ?? []), ...nuevas]);
    totales.current.set(galleryId, (totales.current.get(galleryId) ?? 0) + nuevas.length);
    void procesar(galleryId);
  };

  const retryUpload = (galleryId: number) => void procesar(galleryId);

  const cancelUpload = (galleryId: number) => {
    colas.current.delete(galleryId);
    totales.current.delete(galleryId);
    mostrar(galleryId, null);
  };

  return { uploads, uploadWithProgress, retryUpload, cancelUpload };
}
