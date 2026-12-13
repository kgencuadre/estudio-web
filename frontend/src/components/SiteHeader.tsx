import { Camera } from 'lucide-react';
import { Link } from 'react-router-dom';

export type PublicPage = 'home' | 'about' | 'blog' | 'client';
export type PublicNavLabels = { about: string; blog: string; portfolio: string; client: string; contact: string };
const defaultLabels: PublicNavLabels = { about: 'About', blog: 'Blog', portfolio: 'Portfolio', client: 'Mis galerías', contact: 'Contacto' };

export function SiteHeader({ studioName, activePage, labels = defaultLabels }: { studioName: string; activePage: PublicPage; labels?: PublicNavLabels }) {
  return (
    <header className="kg-header kg-site-header sticky top-0 z-40">
      <div className="kg-site-header-inner mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-2" aria-label={`${studioName}, inicio`}>
          <Camera className="h-5 w-5 shrink-0 text-amber-700 sm:h-6 sm:w-6" aria-hidden="true" />
          <span className="truncate text-base font-semibold tracking-tight text-zinc-100 sm:text-lg">{studioName}</span>
        </Link>
        <nav aria-label="Navegación principal" className="kg-site-nav text-xs text-stone-700 sm:text-sm">
          <Link to="/about" aria-current={activePage === 'about' ? 'page' : undefined}>{labels.about}</Link>
          <Link to="/blog" aria-current={activePage === 'blog' ? 'page' : undefined}>{labels.blog}</Link>
          <a href={activePage === 'home' ? '#portafolio' : '/#portafolio'}>{labels.portfolio}</a>
          <Link className="kg-client-link" to="/cliente" aria-current={activePage === 'client' ? 'page' : undefined}>{labels.client}</Link>
          <a href={activePage === 'home' ? '#reservar' : '/#reservar'}>{labels.contact}</a>
        </nav>
      </div>
    </header>
  );
}
