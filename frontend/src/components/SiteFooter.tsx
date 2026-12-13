import { Link } from 'react-router-dom';
import type { PublicNavLabels } from './SiteHeader';

const defaultLabels: PublicNavLabels = { about: 'About', blog: 'Blog', portfolio: 'Portfolio', client: 'Mis galerías', contact: 'Contacto' };

export function SiteFooter({
  studioName,
  contactPhone,
  contactEmail,
  instagramUrl,
  locationText,
  labels = defaultLabels,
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
    <footer className="kg-site-footer border-t py-7">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-4 px-6 text-xs">
        <div>
          <p>© {new Date().getFullYear()} {studioName}</p>
          <p className="mt-1">{locationText}</p>
        </div>
        <nav aria-label="Enlaces del pie de página" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link to="/about">{labels.about}</Link>
          <Link to="/blog">{labels.blog}</Link>
          <Link to="/cliente">{labels.client}</Link>
          {phoneDigits && <a href={`https://wa.me/${phoneDigits}`} target="_blank" rel="noreferrer">WhatsApp: {contactPhone}</a>}
          {contactEmail && <a href={`mailto:${contactEmail}`}>{contactEmail}</a>}
          {instagramUrl && <a href={instagramUrl} target="_blank" rel="noreferrer">Instagram</a>}
        </nav>
      </div>
    </footer>
  );
}
