import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../../../api';

export type Rapida = { id: number; shortcut: string; text: string; filled: string; photo_url: string };

const URL = '/api/admin/inbox/quick-replies';

export type Borrador = { id?: number; shortcut: string; text: string; file?: File; removePhoto?: boolean };

/** Las respuestas guardadas, con las variables ya rellenas para este chat. Se piden al escribir «/». */
export function useRapidas(conversationId: number, active: boolean) {
  const [replies, setReplies] = useState<Rapida[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setReplies(await apiFetch<Rapida[]>(`${URL}?conversation_id=${conversationId}`, {}, true));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las respuestas rápidas.');
    }
  }, [conversationId]);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  const save = async ({ id, shortcut, text, file, removePhoto }: Borrador) => {
    const body = new FormData();
    body.set('shortcut', shortcut);
    body.set('text', text);
    if (file) body.set('file', file);
    if (removePhoto) body.set('remove_photo', 'true');
    await apiFetch(id ? `${URL}/${id}` : URL, { method: id ? 'PUT' : 'POST', body }, true);
    await load();
  };

  const remove = async (id: number) => {
    await apiFetch(`${URL}/${id}`, { method: 'DELETE' }, true);
    await load();
  };

  return { replies, error, save, remove };
}

/** La foto guardada, como si se acabara de elegir para adjuntarla. */
export async function photoFile(reply: Rapida): Promise<File> {
  const response = await fetch(reply.photo_url);
  if (!response.ok) throw new Error('No se pudo traer la foto de la respuesta.');
  const blob = await response.blob();
  return new File([blob], `${reply.shortcut}.webp`, { type: blob.type });
}
