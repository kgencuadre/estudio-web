import { Link } from 'react-router-dom';
import { FOCUS_RING } from '../../ui/styles';
import { sizedUrl } from '../gallery/photos';
import type { PortalGallery } from './api';

function Card({ gallery }: { gallery: PortalGallery }) {
  const count = `${gallery.photo_count} ${gallery.photo_count === 1 ? 'fotografía' : 'fotografías'}`;
  return (
    <li>
      <Link to={`/cliente/galeria/${gallery.slug}`} className={`block h-full overflow-hidden rounded-ui border border-ui-border bg-ui-surface hover:border-ui-border-strong ${FOCUS_RING}`}>
        {gallery.cover_url && <img src={sizedUrl(gallery.cover_url, 'thumb')} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />}
        <div className="p-4">
          <h3 className="font-semibold break-words">{gallery.title}</h3>
          <p className="text-sm text-ui-muted">{[count, gallery.event_date].filter(Boolean).join(' · ')}</p>
        </div>
      </Link>
    </li>
  );
}

export function Galleries({ galleries }: { galleries: PortalGallery[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-ui-display text-(length:--ui-text-xl)">Tus galerías</h2>
      {galleries.length === 0
        ? <p className="text-sm text-ui-muted">Aún no tienes galerías asignadas.</p>
        : <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{galleries.map((gallery) => <Card key={gallery.id} gallery={gallery} />)}</ul>}
    </div>
  );
}
