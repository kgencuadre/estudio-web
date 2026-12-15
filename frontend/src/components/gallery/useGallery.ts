import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';
import type { Gallery, Photo } from '../../types';

export type Notes = Record<number, string>;

const tokenKey = (slug: string) => `gal_pt_${slug}`;
const notesKey = (slug: string) => `kg_gallery_notes_${slug}`;
const query = (token: string) => (token ? `?pt=${encodeURIComponent(token)}` : '');
const message = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

function readNotes(slug: string): Notes {
  try {
    return JSON.parse(localStorage.getItem(notesKey(slug)) || '{}');
  } catch (error) {
    console.warn('Las notas guardadas no se pudieron leer.', error);
    return {};
  }
}

/** Notas de retoque: quedan solo en este dispositivo. */
function useNotes(slug: string, onStatus: (text: string) => void) {
  const [notes, setNotes] = useState<Notes>(() => readNotes(slug));
  const saveNote = (photoId: number, text: string) => {
    const { [photoId]: _previous, ...others } = notes;
    const updated = text.trim() ? { ...others, [photoId]: text.trim() } : others;
    setNotes(updated);
    localStorage.setItem(notesKey(slug), JSON.stringify(updated));
    onStatus('Nota guardada en este dispositivo.');
  };
  return { notes, saveNote };
}

export function useGallery(slug: string) {
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [token, setToken] = useState(() => sessionStorage.getItem(tokenKey(slug)) || '');
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    apiFetch<Gallery>(`/api/galleries/${slug}${query(token)}`)
      .then((data) => { if (live) setGallery(data); })
      .catch((failure) => { if (live) setError(message(failure, 'Galería no encontrada')); });
    return () => { live = false; };
  }, [slug, token]);

  const unlock = async (pin: string) => {
    const result = await apiFetch<{ ok: boolean; token: string }>(`/api/galleries/${slug}/verify-pin`, { method: 'POST', body: JSON.stringify({ pin }) });
    if (!result.token) return;
    sessionStorage.setItem(tokenKey(slug), result.token);
    setToken(result.token);
  };

  const toggleFavorite = async (photoId: number) => {
    if (busy === photoId) return;
    setBusy(photoId);
    try {
      const result = await apiFetch<Pick<Photo, 'id' | 'is_client_favorite'> & {
        selection?: {
          selected_count: number;
          extra_count: number;
          extra_cost: number;
          selection_locked: boolean;
        };
      }>(`/api/galleries/${slug}/photos/${photoId}/favorite${query(token)}`, { method: 'POST' });
      setGallery((previous) => previous && {
        ...previous,
        ...(result.selection || {}),
        photos: previous.photos.map((photo) => (photo.id === photoId ? { ...photo, is_client_favorite: result.is_client_favorite } : photo)),
      });
    } catch (failure) {
      setStatus(message(failure, 'No se pudo actualizar la favorita.'));
    } finally {
      setBusy(null);
    }
  };

  const submitSelection = async (notes: string) => {
    const result = await apiFetch<{
      selected_count: number;
      extra_count: number;
      extra_cost: number;
      selection_locked: boolean;
      selection_submitted_at: string | null;
      selection_notes: string;
    }>(`/api/galleries/${slug}/submit-selection${query(token)}`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
    setGallery((previous) => previous && { ...previous, ...result });
    setStatus('Selección enviada correctamente.');
  };

  const downloadUrl = (photoId: number) => `/api/galleries/${slug}/photos/${photoId}/download${query(token)}`;
  const zipUrl = `/api/galleries/${slug}/download-zip${query(token)}`;

  return { gallery, error, status, setStatus, unlock, toggleFavorite, submitSelection, busy, downloadUrl, zipUrl, ...useNotes(slug, setStatus) };
}

export type GalleryState = ReturnType<typeof useGallery>;
