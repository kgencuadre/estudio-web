import { on } from '../lib/modules';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PublicPage } from '../components/PublicPage';
import { navLabels } from '../components/siteNav';
import { usePublicStudio } from '../components/usePublicStudio';
import { buttonClass } from '../ui/Button';
import { pageTitle } from '../components/pageTitle';
import { t } from '../lib/terms';

export function AboutPage() {
  const studio = usePublicStudio();
  const content = studio?.content;
  const label = navLabels(content).about;
  useEffect(() => {
    if (studio) document.title = pageTitle(label, studio.studio_name);
  }, [label, studio]);

  return (
    <PublicPage studio={studio} activePage="about">
      <p className="text-xs font-bold uppercase tracking-widest text-ui-brand-text">{studio?.studio_name}</p>
      <div className={`mt-4 grid items-start gap-8 ${content?.about_photo_url ? 'lg:grid-cols-[1fr_.9fr] lg:gap-16' : ''}`}>
        <div className="min-w-0">
          <h1 className="font-ui-display text-(length:--ui-text-2xl) text-balance">{content?.about_title || label}</h1>
          {content?.about_subtitle && <p className="mt-5 max-w-2xl text-(length:--ui-text-lg) text-ui-muted">{content.about_subtitle}</p>}
          {content?.about_body && <p className="mt-7 max-w-2xl whitespace-pre-line leading-relaxed">{content.about_body}</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/#reservar" className={buttonClass('primary')}>{content?.about_contact_cta_label || t('Consultar {un|una cita}')} <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
            {on('blog') && <Link to="/blog" className={buttonClass('secondary')}>{content?.about_blog_cta_label || 'Leer el blog'}</Link>}
          </div>
        </div>
        {content?.about_photo_url && <img src={content.about_photo_url} alt="" fetchPriority="high" className="max-h-[680px] w-full rounded-ui object-cover" />}
      </div>
    </PublicPage>
  );
}
