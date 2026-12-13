import type { ReactNode } from 'react';
import { SiteFooter } from './SiteFooter';
import { SiteHeader, type PublicPage as ActivePage } from './SiteHeader';
import { navLabels } from './siteNav';
import type { SiteContentData } from './admin/WebsiteContentTab';

export interface PublicStudio { studio_name: string; content: SiteContentData }

/** Cabecera, contenido alineado con ella y pie, igual en todas las páginas públicas. */
export function PublicPage({ studio, activePage, children }: { studio: PublicStudio | null; activePage: ActivePage; children: ReactNode }) {
  const name = studio?.studio_name || '';
  const content = studio?.content;
  return (
    <div className="flex min-h-svh flex-col bg-ui-bg font-ui text-ui-text">
      <SiteHeader studioName={name} activePage={activePage} labels={navLabels(content)} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-(--ui-space-section) sm:px-6">{children}</main>
      <SiteFooter studioName={name} contactPhone={content?.contact_phone || ''} contactEmail={content?.contact_email || ''} instagramUrl={content?.instagram_url || ''} locationText={content?.location_text || ''} labels={navLabels(content)} />
    </div>
  );
}
