import { Download, Heart, MessageCircle } from 'lucide-react';
import type { Photo } from '../../types';

export type ActionProps = {
  canFavorite: boolean;
  canDownload: boolean;
  busy: number | null;
  onFavorite: (photoId: number) => void;
  onNote: (photo: Photo) => void;
  downloadUrl: (photoId: number) => string;
};

const BUTTON = 'flex min-h-(--ui-tap) min-w-(--ui-tap) items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const DARK = 'bg-black/70 text-white hover:bg-black';

/** Favorita, nota y descarga de una foto, sobre la rejilla o bajo el visor. */
export function PhotoActions({ photo, place, canFavorite, canDownload, busy, onFavorite, onNote, downloadUrl }: ActionProps & { photo: Photo; place: { favorite: string; note: string; download: string } }) {
  const favorite = !!photo.is_client_favorite;
  return (
    <>
      {canFavorite && (
        <button type="button" onClick={() => onFavorite(photo.id)} disabled={busy === photo.id} aria-pressed={favorite} aria-label={favorite ? `Quitar ${photo.original_name} de favoritas` : `Agregar ${photo.original_name} a favoritas`} className={`${BUTTON} ${favorite ? 'bg-rose-600 text-white' : DARK} ${place.favorite}`}>
          <Heart className={`h-5 w-5 ${favorite ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>
      )}
      {favorite && (
        <button type="button" onClick={() => onNote(photo)} aria-label={`Escribir nota para ${photo.original_name}`} className={`${BUTTON} ${DARK} ${place.note}`}>
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
      {canDownload && (
        <a href={downloadUrl(photo.id)} aria-label={`Descargar foto ${photo.original_name}`} className={`${BUTTON} ${DARK} ${place.download}`}>
          <Download className="h-5 w-5" aria-hidden="true" />
        </a>
      )}
    </>
  );
}
