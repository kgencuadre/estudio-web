import type { SiteContentData } from './admin/WebsiteContentTab';
import { on } from '../lib/modules';

export type PublicNavLabels = { about: string; blog: string; portfolio: string; client: string; contact: string };

const DEFAULT_LABELS: PublicNavLabels = { about: 'Sobre nosotros', blog: 'Blog', portfolio: 'Portafolio', client: 'Mis galerías', contact: 'Contacto' };

/** Los textos del menú salen de los ajustes; si faltan, quedan los de fábrica. */
export function navLabels(content?: Partial<SiteContentData>): PublicNavLabels {
  return {
    about: content?.nav_about_label || DEFAULT_LABELS.about,
    blog: content?.nav_blog_label || DEFAULT_LABELS.blog,
    portfolio: content?.nav_portfolio_label || DEFAULT_LABELS.portfolio,
    // Sin galerías, «Mis galerías» no diría la verdad.
    client: on('galerias') ? content?.nav_client_label || DEFAULT_LABELS.client : 'Mi cuenta',
    contact: content?.nav_contact_label || DEFAULT_LABELS.contact,
  };
}
