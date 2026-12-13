import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { apiFetch } from '../api';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import type { SiteContentData } from '../components/admin/WebsiteContentTab';

interface AboutResponse { studio_name: string; content: SiteContentData }

export function AboutPage() {
  const [data, setData] = useState<AboutResponse | null>(null);
  useEffect(() => {
    apiFetch<AboutResponse>('/api/studio').then((result) => {
      setData(result);
      document.title = `About | ${result.studio_name}`;
    }).catch(() => { document.title = 'About | KG Encuadre'; });
  }, []);
  const content = data?.content;
  return <div className="kg-public-page">
    <SiteHeader studioName={data?.studio_name || 'KG Encuadre'} activePage="about" labels={{ about: content?.nav_about_label || 'About', blog: content?.nav_blog_label || 'Blog', portfolio: content?.nav_portfolio_label || 'Portfolio', client: content?.nav_client_label || 'Mis galerías', contact: content?.nav_contact_label || 'Contacto' }} />
    <main className="kg-page-content">
      <p className="kg-page-eyebrow">{data?.studio_name || 'KG Encuadre'} · {content?.nav_about_label || 'About'}</p>
      <div className={`mt-4 grid items-center gap-8 ${content?.about_photo_url ? 'lg:grid-cols-[1fr_.9fr] lg:gap-16' : ''}`}>
        <div>
          <h1 className="max-w-3xl text-5xl leading-[1.02] sm:text-7xl">{content?.about_title || 'Sobre KG Encuadre'}</h1>
          {content?.about_subtitle && <p className="mt-5 max-w-2xl text-xl leading-relaxed text-stone-700">{content.about_subtitle}</p>}
          {content?.about_body ? <div className="kg-page-body mt-7 max-w-2xl whitespace-pre-line">{content.about_body}</div> : <p className="mt-7 max-w-xl rounded-xl border border-stone-200 bg-white/60 p-4 text-sm text-stone-600">Información pendiente de completar desde el panel de administración.</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/#reservar" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-stone-900 px-6 text-sm font-semibold text-white hover:bg-stone-700">{content?.about_contact_cta_label || 'Consultar una sesión'} <ArrowRight className="h-4 w-4"/></Link>
            <Link to="/blog" className="inline-flex min-h-12 items-center rounded-full border border-stone-300 px-6 text-sm font-semibold text-stone-800 hover:bg-white">{content?.about_blog_cta_label || 'Leer el blog'}</Link>
          </div>
        </div>
        {content?.about_photo_url && <figure className="m-0"><img src={content.about_photo_url} alt="" fetchPriority="high" className="max-h-[680px] w-full object-cover"/></figure>}
      </div>
    </main>
    <SiteFooter studioName={data?.studio_name || 'KG Encuadre'} contactPhone={content?.contact_phone || ''} contactEmail={content?.contact_email || ''} instagramUrl={content?.instagram_url || ''} locationText={content?.location_text || ''} labels={{ about: content?.nav_about_label || 'About', blog: content?.nav_blog_label || 'Blog', portfolio: content?.nav_portfolio_label || 'Portfolio', client: content?.nav_client_label || 'Mis galerías', contact: content?.nav_contact_label || 'Contacto' }}/>
  </div>;
}
