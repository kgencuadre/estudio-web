import { on } from '../lib/modules';
import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { IconoMarca } from './IconoMarca';
import { Link, useLocation } from 'react-router-dom';
import { FOCUS_RING } from '../ui/styles';
import { navLabels, type PublicNavLabels } from './siteNav';

export type PublicPage = 'home' | 'about' | 'blog' | 'client' | 'other';

const LINK = `flex min-h-(--ui-tap) items-center rounded-ui-sm px-3 text-sm font-medium text-ui-muted hover:text-ui-text aria-[current=page]:text-ui-text aria-[current=page]:underline aria-[current=page]:underline-offset-4 ${FOCUS_RING}`;
const CLIENT_LINK = `flex min-h-(--ui-tap) items-center justify-center rounded-full bg-ui-brand px-4 text-sm font-semibold text-ui-on-brand hover:bg-ui-brand-hover ${FOCUS_RING}`;

export function SiteHeader({ studioName, activePage, labels = navLabels(), hidePortfolio = false }: { studioName: string; activePage: PublicPage; labels?: PublicNavLabels; hidePortfolio?: boolean }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const home = activePage === 'home' ? '' : '/';

  // Cada navegación (también a un ancla) pliega el menú.
  useEffect(() => { setOpen(false); }, [location.key]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return;
    setOpen(false);
    toggle.current?.focus();
  };

  return (
    <header onKeyDown={onKeyDown} className="sticky top-0 z-40 border-b border-ui-border bg-ui-bg font-ui">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 px-4 py-2 sm:px-6">
        <Link to="/" aria-label={`${studioName}, inicio`} className={`flex min-h-(--ui-tap) min-w-0 flex-1 items-center gap-2 rounded-ui-sm ${FOCUS_RING}`}>
          <IconoMarca className="h-6 w-6 shrink-0 text-ui-brand-text" aria-hidden="true" />
          <span className="truncate text-lg font-semibold tracking-tight text-ui-text">{studioName}</span>
        </Link>
        <button ref={toggle} type="button" aria-expanded={open} aria-controls="menu-del-sitio" onClick={() => setOpen(!open)} className={`flex min-h-(--ui-tap) cursor-pointer items-center gap-2 rounded-ui-sm border border-ui-border-strong px-3 text-sm font-semibold text-ui-text md:hidden ${FOCUS_RING}`}>
          {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          Menú
        </button>
        <nav id="menu-del-sitio" aria-label="Navegación principal" onClick={() => setOpen(false)} className={`${open ? 'flex' : 'hidden'} w-full flex-col gap-1 py-2 md:flex md:w-auto md:flex-row md:items-center md:py-0`}>
          <Link className={LINK} to="/about" aria-current={activePage === 'about' ? 'page' : undefined}>{labels.about}</Link>
          {on('blog') && <Link className={LINK} to="/blog" aria-current={activePage === 'blog' ? 'page' : undefined}>{labels.blog}</Link>}
          {!hidePortfolio && <a className={LINK} href={`${home}#portafolio`}>{labels.portfolio}</a>}
          <a className={LINK} href={`${home}#reservar`}>{labels.contact}</a>
          {on('portal') && <Link className={CLIENT_LINK} to="/cliente" aria-current={activePage === 'client' ? 'page' : undefined}>{labels.client}</Link>}
        </nav>
      </div>
    </header>
  );
}
