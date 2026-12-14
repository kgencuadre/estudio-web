import { on } from '../lib/modules';
import { Link } from 'react-router-dom';
import { FOCUS_RING } from '../ui/styles';
import { navLabels, type PublicNavLabels } from './siteNav';

const LINK = `flex min-h-(--ui-tap) items-center rounded-ui-sm text-sm text-ui-muted hover:text-ui-text hover:underline ${FOCUS_RING}`;

export function SiteFooter({
  studioName,
  contactPhone,
  contactEmail,
  instagramUrl,
  locationText,
  labels = navLabels(),
}: {
  studioName: string;
  contactPhone: string;
  contactEmail: string;
  instagramUrl: string;
  locationText: string;
  labels?: PublicNavLabels;
}) {
  const phoneDigits = contactPhone.replace(/\D/g, '');
  return (
    <footer className="border-t border-ui-border bg-ui-bg py-8 font-ui">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="text-sm text-ui-muted">
          <p className="font-semibold text-ui-text">© {new Date().getFullYear()} {studioName}</p>
          <p className="mt-1">{locationText}</p>
        </div>
        <nav aria-label="Enlaces del pie de página" className="flex flex-wrap items-center gap-x-5">
          <Link className={LINK} to="/about">{labels.about}</Link>
          {on('blog') && <Link className={LINK} to="/blog">{labels.blog}</Link>}
          {on('portal') && <Link className={LINK} to="/cliente">{labels.client}</Link>}
          {phoneDigits && <a className={LINK} href={`https://wa.me/${phoneDigits}`} target="_blank" rel="noreferrer">WhatsApp: {contactPhone}</a>}
          {contactEmail && <a className={LINK} href={`mailto:${contactEmail}`}>{contactEmail}</a>}
          {instagramUrl && <a className={LINK} href={instagramUrl} target="_blank" rel="noreferrer">Instagram</a>}
        </nav>
      </div>
    </footer>
  );
}
