import type { Photo } from '../../types';
import { PhotoActions, type ActionProps } from './PhotoActions';
import { sizedUrl } from './photos';

const CORNERS = { favorite: 'absolute top-1 right-1', note: 'absolute top-1 left-1', download: 'absolute right-1 bottom-1' };
// Las primeras se piden de inmediato; el resto, al acercarse.
const EAGER = 4;

export function PhotoGrid({ photos, onOpen, ...actions }: ActionProps & { photos: Photo[]; onOpen: (index: number) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
      {photos.map((photo, index) => (
        <li key={photo.id} className="relative aspect-[4/3] overflow-hidden rounded-ui-sm bg-ui-surface-2 [content-visibility:auto]">
          <button type="button" onClick={() => onOpen(index)} aria-label={`Abrir foto ${index + 1}: ${photo.original_name}`} className="h-full w-full cursor-zoom-in focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-ui-brand-text">
            <img src={sizedUrl(photo.url, 'thumb')} alt={photo.original_name} loading={index < EAGER ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover" />
          </button>
          <PhotoActions photo={photo} place={CORNERS} {...actions} />
        </li>
      ))}
    </ul>
  );
}
