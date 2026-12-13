import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Instagram,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';
import { ChatWidget } from '../components/ChatWidget';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { DEFAULT_SITE_CONTENT, type BlogPostData, type SiteContentData } from '../components/admin/WebsiteContentTab';
import type { Package, Photo } from '../types';

interface StudioData {
  studio_name: string;
  public_description?: string;
  currency: string;
  packages: Package[];
  portfolio: Photo[];
  content: SiteContentData;
}

function formatCLP(currency: string, value: number): string {
  return `${currency}${Math.round(value).toLocaleString('es-CL')}`;
}

export function HomePage() {
  const [studio, setStudio] = useState<StudioData>({
    studio_name: 'KG.Encuadre',
    currency: '$',
    packages: [],
    portfolio: [],
    content: DEFAULT_SITE_CONTENT,
  });
  const [blogPosts, setBlogPosts] = useState<BlogPostData[]>([]);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    package_id: '',
    preferred_date: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const lightboxRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    apiFetch<StudioData>('/api/studio')
      .then((data) => {
        setStudio(data);
        document.title = `${data.studio_name} — Estudio Fotográfico`;
        const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
        if (description && data.public_description) description.content = data.public_description;
        const ogTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
        if (ogTitle) ogTitle.content = `${data.studio_name} — Estudio Fotográfico`;
        const ogDescription = document.querySelector<HTMLMetaElement>('meta[property="og:description"]');
        if (ogDescription && data.public_description) ogDescription.content = data.public_description;
      })
      .catch(() => {});
    apiFetch<BlogPostData[]>('/api/blog').then(setBlogPosts).catch(() => {});
  }, []);

  const portfolio = studio.portfolio;
  const content = studio.content;
  const totalPortfolio = portfolio.length;
  const activePhoto = lightboxIdx !== null && totalPortfolio > 0 ? portfolio[lightboxIdx] : null;

  const goPrev = useCallback(() => {
    if (totalPortfolio === 0) return;
    setLightboxIdx((i) => (i === null ? 0 : (i - 1 + totalPortfolio) % totalPortfolio));
  }, [totalPortfolio]);

  const goNext = useCallback(() => {
    if (totalPortfolio === 0) return;
    setLightboxIdx((i) => (i === null ? 0 : (i + 1) % totalPortfolio));
  }, [totalPortfolio]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, goPrev, goNext]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const selectedPkg = studio.packages.find((p) => String(p.id) === form.package_id);
      await apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          email: form.email,
          package_id: selectedPkg ? selectedPkg.id : null,
          package_name: selectedPkg ? selectedPkg.name : '',
          preferred_date: form.preferred_date,
          message: form.message,
        }),
      });
      setSubmitted(true);
      setForm({ name: '', phone: '', email: '', package_id: '', preferred_date: '', message: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar solicitud');
    } finally {
      setSubmitting(false);
    }
  };

  const heroBg = content.hero_photo_url || portfolio[0]?.url;

  return (
    <div className="kg-home min-h-screen overflow-x-hidden pb-20">
      {/* Navbar */}
      <SiteHeader studioName={studio.studio_name} activePage="home" labels={{ about: content.nav_about_label, blog: content.nav_blog_label, portfolio: content.nav_portfolio_label, client: content.nav_client_label, contact: content.nav_contact_label }} />

      {/* Editorial Hero with Background Photo */}
      <section className="kg-hero">
        <div className="kg-hero-copy">
          <p className="kg-eyebrow">{content.hero_kicker}</p>
          <h1>{content.hero_title}</h1>
          <p className="kg-hero-lede">
            {content.public_description}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="#portafolio"
              className="rounded-full bg-stone-900 px-7 py-3 text-sm font-semibold text-white transition hover:bg-stone-700"
            >
              {content.hero_portfolio_cta}
            </a>
            <a
              href="#reservar"
              className="rounded-full border border-stone-300 bg-white/70 px-7 py-3 text-sm font-semibold text-stone-900 transition hover:bg-white"
            >
              {content.hero_contact_cta}
            </a>
          </div>
        </div>
        {heroBg ? <figure className="kg-hero-image"><img src={heroBg} alt={portfolio.find((photo) => photo.id === content.hero_photo_id)?.original_name || portfolio[0]?.original_name || 'Fotografía destacada'} fetchPriority="high" decoding="async" />{content.hero_caption && <figcaption>{content.hero_caption}</figcaption>}</figure> : <div className="kg-hero-empty"><ImageIcon aria-hidden="true"/><span>{content.portfolio_empty_message}</span></div>}
      </section>

      {/* 3-Step Experience */}
      {content.process_items.length > 0 && <section id="como-funciona" className="mx-auto max-w-6xl px-6 py-14">
        <h2 className="mb-7 text-2xl font-bold text-white sm:text-3xl">{content.process_title}</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {content.process_items.map((item, index) => (
            <div key={`${item.title}-${index}`} className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-6">
              <span className="text-xs font-bold tracking-widest text-amber-400">{String(index + 1).padStart(2, '0')}</span>
              <h3 className="mt-2 text-base font-bold text-white">{item.title}</h3>
              <p className="mt-1.5 text-sm text-zinc-400">{item.description}</p>
            </div>
          ))}
        </div>
      </section>}

      {/* Interactive Portfolio */}
      <section id="portafolio" className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">{content.portfolio_title}</h2>
            <p className="mt-1 text-sm text-zinc-400">{content.portfolio_description}</p>
          </div>
          {content.instagram_url &&
          <a
            href={content.instagram_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 hover:text-amber-300"
          >
            <Instagram className="h-4 w-4" /> {content.instagram_label}
          </a>
          }
        </div>

        {portfolio.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {portfolio.map((photo, idx) => (
              <button
                type="button"
                key={photo.id}
                onClick={() => setLightboxIdx(idx)}
                className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 text-left"
              >
                <img
                  src={photo.url}
                  alt={photo.original_name}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/50 p-6 text-center">
              <ImageIcon className="mb-3 h-8 w-8 text-zinc-600" />
              <p className="text-sm font-medium text-zinc-300">{content.portfolio_empty_message}</p>
            </div>
          </div>
        )}
      </section>

      {blogPosts.length > 0 && <section className="mx-auto max-w-6xl px-6 py-12" aria-labelledby="home-blog-title">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="home-blog-title" className="text-2xl font-bold text-white sm:text-3xl">{content.blog_title}</h2>{content.blog_intro && <p className="mt-2 max-w-2xl text-sm text-zinc-400">{content.blog_intro}</p>}</div>
          <Link to="/blog" className="text-sm font-semibold text-amber-400 hover:underline">{content.home_blog_all_label}</Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {blogPosts.slice(0, 3).map((post) => <Link key={post.id} to={`/blog/${post.slug}`} className="group overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50">
            {post.cover_image_url && <img src={post.cover_image_url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.02]"/>}
            <div className="p-5">{post.category && <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">{post.category}</p>}<h3 className="mt-2 text-lg font-semibold text-white">{post.title}</h3>{post.excerpt && <p className="mt-2 line-clamp-3 text-sm text-zinc-400">{post.excerpt}</p>}</div>
          </Link>)}
        </div>
      </section>}

      {/* Packages */}
      {studio.packages.length > 0 && <section id="paquetes" className="mx-auto max-w-6xl px-6 py-16">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">{content.packages_title}</h2>
          <p className="mt-2 text-sm text-zinc-400">{content.packages_description}</p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {studio.packages.map((pkg) => (
            <div
              key={pkg.id}
              className={`relative flex flex-col justify-between rounded-2xl border p-6 transition ${
                pkg.is_popular
                  ? 'border-amber-400 bg-zinc-900 shadow-xl shadow-amber-400/10'
                  : 'border-zinc-800 bg-zinc-900/80 hover:border-amber-400/50'
              }`}
            >
              {pkg.is_popular && (
                <span className="absolute -top-3 right-5 inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-0.5 text-[11px] font-bold text-zinc-950">
                  <Sparkles className="h-3 w-3" /> {content.popular_package_label}
                </span>
              )}
              <div>
                <h3 className="text-lg font-semibold text-white">{pkg.name}</h3>
                <p className="mt-2 text-3xl font-bold text-amber-400">{formatCLP(studio.currency, pkg.price)}</p>
                <p className="mt-3 text-sm text-zinc-400">{pkg.description}</p>
                <div className="mt-5 space-y-2 border-t border-zinc-800 pt-4 text-sm text-zinc-300">
                  {pkg.deliverables.split(',').map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <span>{item.trim()}</span>
                    </div>
                  ))}
                </div>
              </div>
              <a
                href="#reservar"
                onClick={() => setForm((f) => ({ ...f, package_id: String(pkg.id) }))}
                className={`mt-6 block rounded-xl py-2.5 text-center text-sm font-semibold transition ${
                  pkg.is_popular
                    ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                    : 'bg-zinc-800 text-white hover:bg-amber-400 hover:text-zinc-950'
                }`}
              >
                {content.package_cta_label}
              </a>
            </div>
          ))}
        </div>

        {content.packages_note && <p className="mt-6 text-center text-xs text-zinc-400">{content.packages_note}</p>}
      </section>}

      {content.faq_items.length > 0 && <section className="mx-auto max-w-6xl px-6 py-12" aria-labelledby="faq-title">
        <div className="mx-auto max-w-3xl">
          <h2 id="faq-title" className="text-center text-2xl font-bold text-white sm:text-3xl">{content.faq_title}</h2>
          <div className="mt-7 divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/50 px-5">
            {content.faq_items.map(({ question, answer }) => <details key={question} className="group py-4">
              <summary className="cursor-pointer list-none font-medium text-zinc-100 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400">
                <span className="flex items-center justify-between gap-4">{question}<span aria-hidden="true" className="text-amber-400 group-open:rotate-45">＋</span></span>
              </summary>
              <p className="mt-3 pr-8 text-sm leading-relaxed text-zinc-400">{answer}</p>
            </details>)}
          </div>
        </div>
      </section>}

      {/* Booking Form */}
      <section id="reservar" className="mx-auto max-w-3xl px-6 py-16">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-8">
          <h2 className="text-2xl font-bold text-white">{content.booking_title}</h2>
          <p className="mt-1 text-sm text-zinc-400">{content.booking_description}</p>
          <p className="mt-2 text-xs text-zinc-500">{content.booking_required_note}</p>

          {submitted ? (
            <div className="mt-6 flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-emerald-300">
              <CheckCircle2 className="h-6 w-6 shrink-0" />
              <div>
                <p className="font-semibold">{content.booking_success_title}</p>
                <p className="text-sm text-emerald-200/80">{content.booking_success_description}</p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleBook} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="book-name" className="mb-1.5 block text-xs font-medium text-zinc-300">{content.booking_name_label} *</label>
                  <input
                    id="book-name"
                    name="name"
                    required
                    type="text"
                    autoComplete="name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder={content.booking_name_placeholder}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="book-phone" className="mb-1.5 block text-xs font-medium text-zinc-300">{content.booking_phone_label} *</label>
                  <input
                    id="book-phone"
                    name="phone"
                    required
                    type="tel"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder={content.booking_phone_placeholder}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="book-email" className="mb-1.5 block text-xs font-medium text-zinc-300">{content.booking_email_label}</label>
                  <input
                    id="book-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder={content.booking_email_placeholder}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="book-date" className="mb-1.5 block text-xs font-medium text-zinc-300">{content.booking_date_label}</label>
                  <input
                    id="book-date"
                    name="preferred_date"
                    type="date"
                    value={form.preferred_date}
                    onChange={(e) => setForm({ ...form, preferred_date: e.target.value })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="book-package" className="mb-1.5 block text-xs font-medium text-zinc-300">{content.booking_package_label}</label>
                <select
                  id="book-package"
                  name="package_id"
                  value={form.package_id}
                  onChange={(e) => setForm({ ...form, package_id: e.target.value })}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                >
                  <option value="">{content.booking_package_empty_label}</option>
                  {studio.packages.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} ({formatCLP(studio.currency, pkg.price)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="book-message" className="mb-1.5 block text-xs font-medium text-zinc-300">{content.booking_message_label}</label>
                <textarea
                  id="book-message"
                  name="message"
                  rows={3}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder={content.booking_message_placeholder}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {submitting ? content.booking_sending_label : content.booking_submit_label}
              </button>
            </form>
          )}
        </div>
      </section>

      <SiteFooter studioName={studio.studio_name} contactPhone={content.contact_phone} contactEmail={content.contact_email} instagramUrl={content.instagram_url} locationText={content.location_text} labels={{ about: content.nav_about_label, blog: content.nav_blog_label, portfolio: content.nav_portfolio_label, client: content.nav_client_label, contact: content.nav_contact_label }} />

      <ChatWidget studioName={studio.studio_name} greeting={content.chat_greeting} buttonLabel={content.chat_button_label} statusLabel={content.chat_status_label} phoneLabel={content.chat_phone_label} phonePlaceholder={content.chat_phone_placeholder} inputPlaceholder={content.chat_input_placeholder} loadingLabel={content.chat_loading_label} errorMessage={content.chat_error_message} sendLabel={content.chat_send_label} uploadTitle={content.chat_upload_title} fullPageHint={content.chat_fullpage_hint} />
      {content.contact_phone.replace(/\D/g, '') && <a
        href={`https://wa.me/${content.contact_phone.replace(/\D/g, '')}`}
        target="_blank"
        rel="noreferrer"
        aria-label="Contactar por WhatsApp"
        className="fixed bottom-20 left-4 z-50 inline-flex h-12 w-12 items-center justify-center rounded-full border border-emerald-300/30 bg-emerald-500 text-white shadow-lg transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 sm:bottom-5 sm:left-5"
      >
        <MessageSquare className="h-5 w-5" aria-hidden="true" />
      </a>}

      {/* Portfolio Lightbox (Native <dialog> top-layer) */}
      <dialog
        ref={(el) => {
          lightboxRef.current = el;
          if (el && activePhoto && !el.open) el.showModal();
          else if (el && !activePhoto && el.open) el.close();
        }}
        onClose={() => setLightboxIdx(null)}
        aria-label="Visor de fotografía del portafolio"
        {...({ closedby: 'any' } as Record<string, string>)}
        className="h-full w-full"
      >
        {activePhoto && lightboxIdx !== null && (
          <div className="grid h-full w-full grid-rows-[auto_minmax(0,1fr)] gap-3 p-4 sm:gap-5 sm:p-6" onClick={() => setLightboxIdx(null)}>
            <div className="flex justify-end">
              <button type="button" onClick={() => setLightboxIdx(null)} aria-label="Cerrar visor" className="rounded-full bg-zinc-800 p-2 text-white hover:bg-zinc-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid min-h-0 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center justify-items-center gap-2 sm:grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] sm:gap-4">
              {totalPortfolio > 1 ? <button type="button" onClick={(e) => { e.stopPropagation(); goPrev(); }} aria-label="Foto anterior" className="rounded-full bg-zinc-900/90 p-2.5 text-white hover:bg-amber-400 hover:text-zinc-950 sm:p-3"><ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" /></button> : <span />}
              <img src={activePhoto.url} alt={activePhoto.original_name} onClick={(e) => e.stopPropagation()} className="max-h-[calc(100dvh-8rem)] max-w-full rounded-xl object-contain" />
              {totalPortfolio > 1 ? <button type="button" onClick={(e) => { e.stopPropagation(); goNext(); }} aria-label="Foto siguiente" className="rounded-full bg-zinc-900/90 p-2.5 text-white hover:bg-amber-400 hover:text-zinc-950 sm:p-3"><ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" /></button> : <span />}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
