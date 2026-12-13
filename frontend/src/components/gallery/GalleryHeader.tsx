import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { buttonClass } from '../../ui/Button';
import type { Gallery } from '../../types';
import { remainingLabel, sizedUrl } from './photos';

const facts = (gallery: Gallery) => [
  gallery.client_name,
  gallery.event_date,
  `${gallery.photos.length} fotografías`,
  gallery.expires_at && remainingLabel(gallery.expires_at),
].filter(Boolean).join(' · ');

/** Barra con el nombre del estudio y la portada con el título de la galería. */
export function GalleryHeader({ gallery, studio, showCover }: { gallery: Gallery; studio: string; showCover: boolean }) {
  const cover = showCover ? gallery.photos[0] : undefined;
  return (
    <header>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Link to="/cliente" className={`${buttonClass('quiet')} -ml-4`}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Mis galerías</Link>
        <p className="min-w-0 truncate text-sm font-semibold">{studio}</p>
      </div>
      <div data-cover className={`relative isolate flex items-end overflow-hidden ${cover ? 'min-h-[55svh] bg-black text-white' : 'border-t border-ui-border'}`}>
        {cover && <img src={sizedUrl(cover.url, 'view')} alt="" fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover" />}
        {cover && <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />}
        <div className={`mx-auto w-full max-w-6xl px-4 sm:px-6 ${cover ? 'pt-24 pb-8' : 'py-5'}`}>
          <h1 className={`font-ui-display leading-tight break-words ${cover ? 'text-(length:--ui-text-3xl)' : 'text-(length:--ui-text-2xl)'}`}>{gallery.title}</h1>
          <p className={`mt-2 text-sm ${cover ? 'text-white' : 'text-ui-muted'}`}>{facts(gallery)}</p>
        </div>
      </div>
    </header>
  );
}
