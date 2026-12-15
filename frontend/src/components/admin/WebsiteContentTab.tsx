import { on } from '../../lib/modules';
import { THEMES, THEME_LABELS } from '../../ui/brand';
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Check, ExternalLink, ImagePlus, Plus, Save, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../api';
import type { Gallery, Photo } from '../../types';

import { TestimonialsEditor, type Testimonial } from './TestimonialsEditor';
import { BarraCambios } from './web/BarraCambios';
import { VistaPrevia } from './web/VistaPrevia';
import { Portafolio } from './web/Portafolio';
import { useMediaQuery } from './web/useMediaQuery';
import { t } from '../../lib/terms';

export interface SiteContentData {
  studio_name: string; public_description: string; currency: string; timezone: string;
  brand_color: string; site_theme: string;
  location_text: string; hero_kicker: string; hero_title: string; hero_portfolio_cta: string; hero_contact_cta: string; hero_caption: string;
  hero_photo_id: number | null; hero_photo_url: string;
  process_title: string; process_items: { title: string; description: string }[];
  portfolio_title: string; portfolio_description: string; instagram_url: string; instagram_label: string; portfolio_empty_message: string;
  packages_title: string; packages_description: string; packages_note: string; popular_package_label: string; package_cta_label: string;
  faq_title: string; faq_items: { question: string; answer: string }[];
  testimonials_title: string; testimonials: Testimonial[];
  booking_title: string; booking_description: string; booking_success_title: string; booking_success_description: string;
  booking_required_note: string; booking_name_label: string; booking_name_placeholder: string; booking_phone_label: string; booking_phone_placeholder: string; booking_email_label: string; booking_email_placeholder: string;
  booking_date_label: string; booking_package_label: string; booking_package_empty_label: string; booking_message_label: string;
  booking_message_placeholder: string; booking_submit_label: string;
  contact_phone: string; contact_email: string; about_title: string; about_subtitle: string; about_body: string;
  about_photo_id: number | null; about_photo_url: string; blog_intro: string; blog_title: string;
  chat_button_label: string; chat_greeting: string; chat_status_label: string;
  nav_about_label: string; nav_blog_label: string; nav_portfolio_label: string; nav_client_label: string; nav_contact_label: string;
  home_blog_all_label: string; about_contact_cta_label: string; about_blog_cta_label: string;
  blog_back_label: string; blog_more_label: string; blog_read_label: string; blog_empty_label: string; blog_error_label: string; blog_post_error_label: string;
  booking_sending_label: string;
  booking_times: string; booking_weekdays: string; booking_blocked_dates: string;
  chat_phone_label: string; chat_phone_placeholder: string; chat_input_placeholder: string; chat_loading_label: string; chat_error_message: string; chat_send_label: string; chat_upload_title: string; chat_fullpage_hint: string;
  web_calls_enabled?: boolean;
}

export interface BlogPostData {
  id: number; slug: string; title: string; excerpt: string; body: string; category: string;
  cover_photo_id: number | null; cover_image_url: string; is_published: boolean; created_at: string; updated_at: string;
}

export const DEFAULT_SITE_CONTENT: SiteContentData = {
  studio_name: '',
  public_description: t('Elige {el|la servicio} ideal para ti y reserva tu {cita} en línea.'),
  currency: '$', timezone: 'America/Santiago', brand_color: '#fbbf24', site_theme: 'dark', location_text: '', hero_kicker: '',
  hero_title: '', hero_portfolio_cta: 'Ver más', hero_contact_cta: t('Reservar {un|una cita}'), hero_caption: '',
  hero_photo_id: null, hero_photo_url: '', process_title: 'Proceso de trabajo', process_items: [],
  portfolio_title: 'Destacados', portfolio_description: t('Una muestra reciente de nuestro trabajo.'), instagram_url: '', instagram_label: '', portfolio_empty_message: t('Aún no hay fotos destacadas.'),
  packages_title: t('{Servicios} y precios'), packages_description: t('Elige la opción que mejor te acomode.'), packages_note: '', popular_package_label: 'Más elegido', package_cta_label: t('Elegir {este|esta servicio}'),
  faq_title: 'Preguntas frecuentes', faq_items: [],
  testimonials_title: t('Lo que dicen {nuestros|nuestras:cliente} {clientes}'), testimonials: [],
  booking_title: 'Envía tu consulta', booking_description: 'Completa el formulario y te responderemos por WhatsApp o correo.',
  booking_success_title: '¡Solicitud enviada con éxito!', booking_success_description: 'Te responderemos muy pronto.',
  booking_required_note: 'Los campos marcados con * son obligatorios.', booking_name_label: 'Nombre completo', booking_name_placeholder: 'Ej. Sofía Martínez', booking_phone_label: 'Teléfono / WhatsApp', booking_phone_placeholder: '+56 9 ...',
  booking_email_label: 'Correo electrónico', booking_email_placeholder: 'laura@correo.com', booking_date_label: 'Fecha deseada', booking_package_label: t('{Servicio} de interés'), booking_package_empty_label: 'Aún no decido / Consultar',
  booking_message_label: 'Cuéntanos qué buscas', booking_message_placeholder: '', booking_submit_label: 'Enviar solicitud',
  contact_phone: '', contact_email: '', about_title: '', about_subtitle: '', about_body: '',
  about_photo_id: null, about_photo_url: '', blog_intro: '', blog_title: 'Blog', chat_button_label: t('Asistente de {Servicios}'), chat_greeting: '', chat_status_label: 'Asistente virtual',
  nav_about_label: 'Sobre nosotros', nav_blog_label: 'Blog', nav_portfolio_label: 'Destacados', nav_client_label: 'Mi cuenta', nav_contact_label: 'Contacto',
  home_blog_all_label: 'Ver todas las entradas', about_contact_cta_label: t('Consultar {un|una cita}'), about_blog_cta_label: 'Leer el blog',
  blog_back_label: 'Volver al blog', blog_more_label: 'Más entradas', blog_read_label: 'Leer artículo', blog_empty_label: 'Todavía no hay artículos publicados.',
  blog_error_label: 'No pudimos cargar las entradas en este momento.', blog_post_error_label: 'No pudimos abrir esta entrada.', booking_sending_label: 'Enviando...',
  booking_times: '10:00, 11:00, 12:00, 15:00, 16:00, 17:00', booking_weekdays: '1,2,3,4,5,6,7', booking_blocked_dates: '',
  chat_phone_label: 'WhatsApp opcional', chat_phone_placeholder: 'Tu WhatsApp (opcional, para enviarte info)', chat_input_placeholder: 'Pregunta por precios, fechas...', chat_loading_label: 'Escribiendo...', chat_error_message: 'Hubo un problema al conectar con el asistente. Intenta de nuevo.', chat_send_label: 'Enviar mensaje', chat_upload_title: 'Enviar imagen (máximo 10 MB antes de comprimir)', chat_fullpage_hint: 'Agrega este chat a tu pantalla de inicio desde el menú del navegador.',
};

const emptyPost = () => ({ title: '', slug: '', excerpt: '', body: '', category: '', cover_photo_id: '', is_published: false });
const fieldClass = 'mt-1.5 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400';
const labelClass = 'block text-sm font-medium text-zinc-300';

const soloCambios = (content: SiteContentData, draft: SiteContentData): Partial<SiteContentData> =>
  Object.fromEntries(Object.entries(draft).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(content[key as keyof SiteContentData])));

export function WebsiteContentTab({
  content,
  cambios,
  setCambios,
  onSave,
  galleries,
}: {
  content: SiteContentData;
  cambios: Partial<SiteContentData>;
  setCambios: Dispatch<SetStateAction<Partial<SiteContentData>>>;
  onSave: () => Promise<void>;
  galleries: Gallery[];
}) {
  const draft = useMemo(() => ({ ...content, ...cambios }), [content, cambios]);
  const setDraft = (update: (current: SiteContentData) => SiteContentData) =>
    setCambios((previous) => soloCambios(content, update({ ...content, ...previous })));
  const [posts, setPosts] = useState<BlogPostData[]>([]);
  const [postDraft, setPostDraft] = useState(emptyPost());
  const [editingPost, setEditingPost] = useState<number | null>(null);
  const [postBusy, setPostBusy] = useState(false);
  const [postStatus, setPostStatus] = useState('');
  const [postStatusIsError, setPostStatusIsError] = useState(false);

  const hayCambios = Object.keys(cambios).length > 0;
  const [viendo, setViendo] = useState(false);
  const ancha = useMediaQuery('(min-width: 1280px)');
  const [propias, setPropias] = useState<Photo[]>([]);
  const photos = useMemo(() => [...propias, ...galleries.flatMap((gallery) => gallery.photos)]
    .filter((photo) => photo.is_portfolio_featured)
    .filter((photo, index, all) => all.findIndex((other) => other.id === photo.id) === index), [galleries, propias]);

  const refreshPosts = async () => setPosts(await apiFetch<BlogPostData[]>('/api/admin/blog-posts', {}, true));
  useEffect(() => { if (on('blog')) void refreshPosts().catch((err) => { setPostStatus(err instanceof Error ? err.message : 'No se pudieron cargar las entradas.'); setPostStatusIsError(true); }); }, []);

  const setField = <K extends keyof SiteContentData>(key: K, value: SiteContentData[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const setProcess = (index: number, key: 'title' | 'description', value: string) => setDraft((current) => ({
    ...current, process_items: current.process_items.map((step, i) => i === index ? { ...step, [key]: value } : step),
  }));
  const setFaq = (index: number, key: 'question' | 'answer', value: string) => setDraft((current) => ({
    ...current, faq_items: current.faq_items.map((item, i) => i === index ? { ...item, [key]: value } : item),
  }));

  const editPost = (post: BlogPostData) => {
    setEditingPost(post.id);
    setPostDraft({ title: post.title, slug: post.slug, excerpt: post.excerpt, body: post.body, category: post.category, cover_photo_id: post.cover_photo_id ? String(post.cover_photo_id) : '', is_published: post.is_published });
    setPostStatus(''); setPostStatusIsError(false);
  };
  const resetPost = () => { setEditingPost(null); setPostDraft(emptyPost()); setPostStatus(''); setPostStatusIsError(false); };
  const savePost = async (event: React.FormEvent) => {
    event.preventDefault(); setPostBusy(true); setPostStatus(''); setPostStatusIsError(false);
    const payload = { ...postDraft, cover_photo_id: postDraft.cover_photo_id ? Number(postDraft.cover_photo_id) : null };
    try {
      if (editingPost) await apiFetch(`/api/admin/blog-posts/${editingPost}`, { method: 'PATCH', body: JSON.stringify(payload) }, true);
      else await apiFetch('/api/admin/blog-posts', { method: 'POST', body: JSON.stringify(payload) }, true);
      await refreshPosts(); resetPost(); setPostStatus(editingPost ? 'Entrada actualizada.' : 'Entrada guardada.');
    } catch (err) { setPostStatus(err instanceof Error ? err.message : 'No se pudo guardar la entrada.'); setPostStatusIsError(true); }
    finally { setPostBusy(false); }
  };
  const deletePost = async (post: BlogPostData) => {
    if (!window.confirm(`¿Eliminar “${post.title}”?`)) return;
    setPostStatus(''); setPostStatusIsError(false);
    try { await apiFetch(`/api/admin/blog-posts/${post.id}`, { method: 'DELETE' }, true); await refreshPosts(); setPostStatus('Entrada eliminada.'); if (editingPost === post.id) resetPost(); }
    catch (err) { setPostStatus(err instanceof Error ? err.message : 'No se pudo eliminar la entrada.'); setPostStatusIsError(true); }
  };

  return (
    <div className="pb-12">
      {!ancha && (
        <div className="mb-3 flex gap-2" role="group" aria-label="Modo del editor">
          {[{ valor: false, nombre: 'Editar' }, { valor: true, nombre: 'Vista previa' }].map((modo) => (
            <button key={modo.nombre} type="button" aria-pressed={viendo === modo.valor} onClick={() => setViendo(modo.valor)}
              className={`min-h-11 flex-1 rounded-xl text-sm ${viendo === modo.valor ? 'bg-amber-400 font-semibold text-zinc-950' : 'bg-zinc-800 text-zinc-200'}`}>{modo.nombre}</button>
          ))}
        </div>
      )}
      {hayCambios && <BarraCambios onGuardar={() => void onSave()} onDescartar={() => setCambios({})} />}
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start xl:gap-6">
      <div className={`min-w-0 space-y-8 ${!ancha && viendo ? 'hidden' : ''}`}>
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-lg font-bold text-white">Contenido de la web principal</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-400">Edita aquí los textos y enlaces públicos. {t('{Los|Las servicios} se administran en “{Servicios}”')} {on('galerias') && ' Las fotos del portfolio se administran en “Galerías”.'}</p></div>
          <a href="/" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 px-3 text-sm text-zinc-200 hover:bg-zinc-800"><ExternalLink className="h-4 w-4"/>Ver web</a>
        </div>
        <form onSubmit={(event) => { event.preventDefault(); void onSave(); }} className="space-y-8">
          <details className="cms-accordion"><summary className="cms-accordion-summary">Etiquetas de navegación y páginas</summary>
            <fieldset className="grid gap-4 border-t border-zinc-800 pt-5 sm:grid-cols-2">
              <legend className="sr-only">Etiquetas de navegación y páginas</legend>
              <label className={labelClass}>Navegación: Sobre nosotros<input className={fieldClass} maxLength={80} value={draft.nav_about_label} onChange={(e) => setField('nav_about_label', e.target.value)} /></label>
              <label className={labelClass}>Navegación: Blog<input className={fieldClass} maxLength={80} value={draft.nav_blog_label} onChange={(e) => setField('nav_blog_label', e.target.value)} /></label>
              <label className={labelClass}>Navegación: Portfolio<input className={fieldClass} maxLength={80} value={draft.nav_portfolio_label} onChange={(e) => setField('nav_portfolio_label', e.target.value)} /></label>
              <label className={labelClass}>{t('Navegación: galerías de {clientes}')}<input className={fieldClass} maxLength={80} value={draft.nav_client_label} onChange={(e) => setField('nav_client_label', e.target.value)} /></label>
              <label className={labelClass}>Navegación: contacto<input className={fieldClass} maxLength={80} value={draft.nav_contact_label} onChange={(e) => setField('nav_contact_label', e.target.value)} /></label>
              <label className={labelClass}>Enlace a todas las entradas<input className={fieldClass} maxLength={100} value={draft.home_blog_all_label} onChange={(e) => setField('home_blog_all_label', e.target.value)} /></label>
              <label className={labelClass}>Botón de contacto en Sobre nosotros<input className={fieldClass} maxLength={100} value={draft.about_contact_cta_label} onChange={(e) => setField('about_contact_cta_label', e.target.value)} /></label>
              <label className={labelClass}>Botón al Blog en Sobre nosotros<input className={fieldClass} maxLength={100} value={draft.about_blog_cta_label} onChange={(e) => setField('about_blog_cta_label', e.target.value)} /></label>
              <label className={labelClass}>Volver al listado del Blog<input className={fieldClass} maxLength={100} value={draft.blog_back_label} onChange={(e) => setField('blog_back_label', e.target.value)} /></label>
              <label className={labelClass}>Enlace a más entradas<input className={fieldClass} maxLength={100} value={draft.blog_more_label} onChange={(e) => setField('blog_more_label', e.target.value)} /></label>
              <label className={labelClass}>Botón de cada artículo<input className={fieldClass} maxLength={100} value={draft.blog_read_label} onChange={(e) => setField('blog_read_label', e.target.value)} /></label>
              <label className={labelClass}>Mensaje si no hay artículos<input className={fieldClass} maxLength={220} value={draft.blog_empty_label} onChange={(e) => setField('blog_empty_label', e.target.value)} /></label>
              <label className={labelClass}>Error al cargar entradas<input className={fieldClass} maxLength={220} value={draft.blog_error_label} onChange={(e) => setField('blog_error_label', e.target.value)} /></label>
              <label className={labelClass}>Error al abrir una entrada<input className={fieldClass} maxLength={220} value={draft.blog_post_error_label} onChange={(e) => setField('blog_post_error_label', e.target.value)} /></label>
              <label className={labelClass}>Formulario mientras se envía<input className={fieldClass} maxLength={100} value={draft.booking_sending_label} onChange={(e) => setField('booking_sending_label', e.target.value)} /></label>
            </fieldset>
          </details>
          {!on('galerias') && <Portafolio onFotos={setPropias} />}
          <details className="cms-accordion" open><summary className="cms-accordion-summary">Portada e identidad</summary>
          <fieldset className="grid gap-4 border-t border-zinc-800 pt-5 sm:grid-cols-2">
            <legend className="sr-only">Portada e identidad</legend>
            
            <label className={labelClass}>Color de marca<input type="color" className={`${fieldClass} cursor-pointer`} value={draft.brand_color} onChange={(e) => setField('brand_color', e.target.value)} /></label>
            <label className={labelClass}>Tema de la web y del panel<select className={fieldClass} value={draft.site_theme} onChange={(e) => setField('site_theme', e.target.value)}>{THEMES.map((theme) => <option key={theme} value={theme}>{THEME_LABELS[theme]}</option>)}</select></label>
            <label className={labelClass}>Nombre que aparece en la web<input className={fieldClass} maxLength={120} value={draft.studio_name} onChange={(e) => setField('studio_name', e.target.value)} required /></label>
            <label className={labelClass}>Ubicación o descriptor<input className={fieldClass} maxLength={180} value={draft.location_text} onChange={(e) => setField('location_text', e.target.value)} /></label>
            <label className={labelClass}>Texto breve sobre tu trabajo<input className={fieldClass} maxLength={180} value={draft.hero_kicker} onChange={(e) => setField('hero_kicker', e.target.value)} /></label>
            <label className={`${labelClass} sm:col-span-2`}>Título de portada<input className={fieldClass} maxLength={180} value={draft.hero_title} onChange={(e) => setField('hero_title', e.target.value)} /></label>
            <label className={`${labelClass} sm:col-span-2`}>Descripción de portada<textarea className={fieldClass} rows={3} maxLength={500} value={draft.public_description} onChange={(e) => setField('public_description', e.target.value)} /></label>
            <label className={labelClass}>{on('galerias') ? 'Texto del botón Portfolio' : 'Texto del botón secundario'}<input className={fieldClass} maxLength={80} value={draft.hero_portfolio_cta} onChange={(e) => setField('hero_portfolio_cta', e.target.value)} /></label>
            <label className={labelClass}>Texto del botón Contacto<input className={fieldClass} maxLength={80} value={draft.hero_contact_cta} onChange={(e) => setField('hero_contact_cta', e.target.value)} /></label>
            <label className={`${labelClass} sm:col-span-2`}>Pie de foto de portada<input className={fieldClass} maxLength={180} value={draft.hero_caption} onChange={(e) => setField('hero_caption', e.target.value)} /></label>
            <label className={`${labelClass} sm:col-span-2`}>Foto de portada<select className={fieldClass} value={draft.hero_photo_id ?? ''} onChange={(e) => setField('hero_photo_id', e.target.value ? Number(e.target.value) : null)}><option value="">{on('galerias') ? 'Usar primera foto destacada del portfolio' : 'Sin foto elegida'}</option>{photos.map((photo) => <option key={photo.id} value={photo.id}>{photo.original_name}</option>)}</select>{on('galerias') && <span className="mt-1 block text-xs text-zinc-500">Solo aparecen fotos que ya están publicadas en el portfolio.</span>}</label>
          </fieldset>
          </details>

          <details className="cms-accordion"><summary className="cms-accordion-summary">Proceso de trabajo</summary>
          <fieldset className="space-y-3 border-t border-zinc-800 pt-5">
            <legend className="sr-only">Proceso de trabajo</legend>
            
            <label className={labelClass}>Título de la sección<input className={fieldClass} maxLength={180} value={draft.process_title} onChange={(e) => setField('process_title', e.target.value)} /></label>
            {draft.process_items.map((step, index) => <div key={index} className="grid gap-3 rounded-xl border border-zinc-800 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
              <label className={labelClass}>Paso {index + 1}<input className={fieldClass} maxLength={100} value={step.title} onChange={(e) => setProcess(index, 'title', e.target.value)} /></label>
              <label className={labelClass}>Descripción<textarea className={fieldClass} rows={2} maxLength={400} value={step.description} onChange={(e) => setProcess(index, 'description', e.target.value)} /></label>
              <button type="button" onClick={() => setDraft((current) => ({ ...current, process_items: current.process_items.filter((_, i) => i !== index) }))} aria-label={`Eliminar paso ${index + 1}`} className="self-end min-h-11 min-w-11 rounded-lg p-3 text-zinc-400 hover:bg-red-950 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
            </div>)}
            <button type="button" onClick={() => setDraft((current) => ({ ...current, process_items: [...current.process_items, { title: '', description: '' }] }))} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-zinc-700 px-3 text-sm text-zinc-200"><Plus className="h-4 w-4"/>Añadir paso</button>
          </fieldset>
          </details>

          <details className="cms-accordion"><summary className="cms-accordion-summary">{on('galerias') ? 'Portfolio y redes' : 'Destacados y redes'}</summary>
          <fieldset className="grid gap-4 border-t border-zinc-800 pt-5 sm:grid-cols-2">
            <legend className="sr-only">{on('galerias') ? 'Portfolio y redes' : 'Destacados y redes'}</legend>
            
            <label className={labelClass}>{on('galerias') ? 'Título del portfolio' : 'Título de la sección destacada'}<input className={fieldClass} maxLength={180} value={draft.portfolio_title} onChange={(e) => setField('portfolio_title', e.target.value)} /></label>
            <label className={labelClass}>Enlace de Instagram<input type="url" className={fieldClass} maxLength={500} value={draft.instagram_url} onChange={(e) => setField('instagram_url', e.target.value)} /></label>
            <label className={`${labelClass} sm:col-span-2`}>Texto bajo el título<input className={fieldClass} maxLength={500} value={draft.portfolio_description} onChange={(e) => setField('portfolio_description', e.target.value)} /></label>
            <label className={labelClass}>Texto del enlace de Instagram<input className={fieldClass} maxLength={100} value={draft.instagram_label} onChange={(e) => setField('instagram_label', e.target.value)} /></label>
          </fieldset>
          </details>

          <details className="cms-accordion"><summary className="cms-accordion-summary">Planes y preguntas frecuentes</summary>
          <fieldset className="grid gap-4 border-t border-zinc-800 pt-5 sm:grid-cols-2">
            <legend className="sr-only">Planes y preguntas frecuentes</legend>
            
            <label className={labelClass}>{t('Título de {servicios}')}<input className={fieldClass} maxLength={180} value={draft.packages_title} onChange={(e) => setField('packages_title', e.target.value)} /></label>
            <label className={labelClass}>{t('Nota bajo {los|las servicios}')}<input className={fieldClass} maxLength={500} value={draft.packages_note} onChange={(e) => setField('packages_note', e.target.value)} /></label>
            <label className={labelClass}>Etiqueta de plan destacado<input className={fieldClass} maxLength={100} value={draft.popular_package_label} onChange={(e) => setField('popular_package_label', e.target.value)} /></label>
            <label className={labelClass}>Botón para elegir un plan<input className={fieldClass} maxLength={100} value={draft.package_cta_label} onChange={(e) => setField('package_cta_label', e.target.value)} /></label>
            <label className={`${labelClass} sm:col-span-2`}>{t('Descripción de {servicios}')}<textarea className={fieldClass} rows={2} maxLength={500} value={draft.packages_description} onChange={(e) => setField('packages_description', e.target.value)} /></label>
            <TestimonialsEditor title={draft.testimonials_title} items={draft.testimonials} onTitle={(value) => setField('testimonials_title', value)} onItems={(items) => setField('testimonials', items)} />
            <label className={`${labelClass} sm:col-span-2`}>Título FAQ<input className={fieldClass} maxLength={180} value={draft.faq_title} onChange={(e) => setField('faq_title', e.target.value)} /></label>
            {draft.faq_items.map((item, index) => <div key={index} className="grid gap-3 rounded-xl border border-zinc-800 p-3 sm:col-span-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto]">
              <label className={labelClass}>Pregunta<input className={fieldClass} maxLength={220} value={item.question} onChange={(e) => setFaq(index, 'question', e.target.value)} /></label>
              <label className={labelClass}>Respuesta<textarea className={fieldClass} rows={2} maxLength={600} value={item.answer} onChange={(e) => setFaq(index, 'answer', e.target.value)} /></label>
              <button type="button" onClick={() => setDraft((current) => ({ ...current, faq_items: current.faq_items.filter((_, i) => i !== index) }))} aria-label={`Eliminar pregunta ${index + 1}`} className="self-end min-h-11 min-w-11 rounded-lg p-3 text-zinc-400 hover:bg-red-950 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
            </div>)}
            <button type="button" onClick={() => setDraft((current) => ({ ...current, faq_items: [...current.faq_items, { question: '', answer: '' }] }))} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-zinc-700 px-3 text-sm text-zinc-200 sm:col-span-2"><Plus className="h-4 w-4"/>Añadir pregunta</button>
          </fieldset>
          </details>

          <details className="cms-accordion"><summary className="cms-accordion-summary">Contacto, reserva y asistente</summary>
            <details className="cms-accordion sm:col-span-2">
              <summary className="cms-accordion-summary">{t('Datos {del|de la negocio} y contacto')}</summary>
              <fieldset className="grid gap-4 border-t border-zinc-800 pt-5 sm:grid-cols-2">
                <legend className="sr-only">{t('Datos {del|de la negocio} y contacto')}</legend>
                <label className={labelClass}>Título de contacto<input className={fieldClass} maxLength={180} value={draft.booking_title} onChange={(e) => setField('booking_title', e.target.value)} /></label>
                <label className={labelClass}>WhatsApp de contacto<input className={fieldClass} maxLength={80} value={draft.contact_phone} onChange={(e) => setField('contact_phone', e.target.value)} /></label>
                <label className={labelClass}>Correo de contacto<input type="email" className={fieldClass} maxLength={180} value={draft.contact_email} onChange={(e) => setField('contact_email', e.target.value)} /></label>
                <label className={labelClass}>Moneda<input className={fieldClass} maxLength={8} value={draft.currency} onChange={(e) => setField('currency', e.target.value)} /></label>
                <label className={`${labelClass} sm:col-span-2`}>Zona horaria<input className={fieldClass} maxLength={80} value={draft.timezone} onChange={(e) => setField('timezone', e.target.value)} /></label>
              </fieldset>
            </details>
            <details className="cms-accordion sm:col-span-2">
              <summary className="cms-accordion-summary">Horario de reservas</summary>
              <div className="grid gap-3 p-3 sm:grid-cols-2">
                <label className={labelClass}>Horas que se ofrecen (separadas por comas)<input className={fieldClass} maxLength={400} value={draft.booking_times} onChange={(e) => setField('booking_times', e.target.value)} /></label>
                <label className={labelClass}>Días de atención (1 = lunes … 7 = domingo)<input className={fieldClass} maxLength={20} value={draft.booking_weekdays} onChange={(e) => setField('booking_weekdays', e.target.value)} /></label>
                <label className={`${labelClass} sm:col-span-2`}>Días bloqueados (AAAA-MM-DD, separados por comas)<textarea className={fieldClass} rows={2} maxLength={4000} value={draft.booking_blocked_dates} onChange={(e) => setField('booking_blocked_dates', e.target.value)} /></label>
              </div>
            </details>
            <details className="cms-accordion sm:col-span-2">
              <summary className="cms-accordion-summary">Formulario de reserva</summary>
              <fieldset className="grid gap-4 border-t border-zinc-800 pt-5 sm:grid-cols-2">
                <legend className="sr-only">Texto y campos del formulario de reserva</legend>
                <label className={`${labelClass} sm:col-span-2`}>Texto del formulario<textarea className={fieldClass} rows={2} maxLength={500} value={draft.booking_description} onChange={(e) => setField('booking_description', e.target.value)} /></label>
                <label className={labelClass}>Mensaje de confirmación<input className={fieldClass} maxLength={180} value={draft.booking_success_title} onChange={(e) => setField('booking_success_title', e.target.value)} /></label>
                <label className={labelClass}>Texto bajo la confirmación<input className={fieldClass} maxLength={500} value={draft.booking_success_description} onChange={(e) => setField('booking_success_description', e.target.value)} /></label>
                <label className={labelClass}>Nota de campos obligatorios<input className={fieldClass} maxLength={220} value={draft.booking_required_note} onChange={(e) => setField('booking_required_note', e.target.value)} /></label>
                <label className={labelClass}>Botón de envío<input className={fieldClass} maxLength={100} value={draft.booking_submit_label} onChange={(e) => setField('booking_submit_label', e.target.value)} /></label>
                <label className={labelClass}>Etiqueta del campo Nombre<input className={fieldClass} maxLength={100} value={draft.booking_name_label} onChange={(e) => setField('booking_name_label', e.target.value)} /></label>
                <label className={labelClass}>Ejemplo del campo Nombre<input className={fieldClass} maxLength={180} value={draft.booking_name_placeholder} onChange={(e) => setField('booking_name_placeholder', e.target.value)} /></label>
                <label className={labelClass}>Etiqueta del campo Teléfono<input className={fieldClass} maxLength={100} value={draft.booking_phone_label} onChange={(e) => setField('booking_phone_label', e.target.value)} /></label>
                <label className={labelClass}>Ejemplo del campo Teléfono<input className={fieldClass} maxLength={100} value={draft.booking_phone_placeholder} onChange={(e) => setField('booking_phone_placeholder', e.target.value)} /></label>
                <label className={labelClass}>Etiqueta del campo Correo<input className={fieldClass} maxLength={100} value={draft.booking_email_label} onChange={(e) => setField('booking_email_label', e.target.value)} /></label>
                <label className={labelClass}>Ejemplo del campo Correo<input className={fieldClass} maxLength={180} value={draft.booking_email_placeholder} onChange={(e) => setField('booking_email_placeholder', e.target.value)} /></label>
                <label className={labelClass}>Etiqueta del campo Fecha<input className={fieldClass} maxLength={100} value={draft.booking_date_label} onChange={(e) => setField('booking_date_label', e.target.value)} /></label>
                <label className={labelClass}>Etiqueta del selector de plan<input className={fieldClass} maxLength={100} value={draft.booking_package_label} onChange={(e) => setField('booking_package_label', e.target.value)} /></label>
                <label className={labelClass}>Opción inicial de plan<input className={fieldClass} maxLength={120} value={draft.booking_package_empty_label} onChange={(e) => setField('booking_package_empty_label', e.target.value)} /></label>
                <label className={labelClass}>Etiqueta del mensaje<input className={fieldClass} maxLength={120} value={draft.booking_message_label} onChange={(e) => setField('booking_message_label', e.target.value)} /></label>
                <label className={`${labelClass} sm:col-span-2`}>Texto de ayuda del mensaje<input className={fieldClass} maxLength={300} value={draft.booking_message_placeholder} onChange={(e) => setField('booking_message_placeholder', e.target.value)} /></label>
              </fieldset>
            </details>
            <details className="cms-accordion sm:col-span-2">
              <summary className="cms-accordion-summary">Asistente</summary>
              <fieldset className="grid gap-4 border-t border-zinc-800 pt-5 sm:grid-cols-2">
                <legend className="sr-only">Texto visible del asistente</legend>
                <label className={labelClass}>Nombre del botón del asistente<input className={fieldClass} maxLength={100} value={draft.chat_button_label} onChange={(e) => setField('chat_button_label', e.target.value)} /></label>
                <label className={labelClass}>Estado visible del asistente<input className={fieldClass} maxLength={160} value={draft.chat_status_label} onChange={(e) => setField('chat_status_label', e.target.value)} /></label>
                <label className={`${labelClass} sm:col-span-2`}>Saludo inicial del asistente<textarea className={fieldClass} rows={2} maxLength={500} value={draft.chat_greeting} onChange={(e) => setField('chat_greeting', e.target.value)} placeholder="Dejar vacío para usar el saludo predeterminado" /></label>
                <label className={labelClass}>Etiqueta de WhatsApp<input className={fieldClass} maxLength={100} value={draft.chat_phone_label} onChange={(e) => setField('chat_phone_label', e.target.value)} /></label>
                <label className={labelClass}>Ayuda para WhatsApp<input className={fieldClass} maxLength={180} value={draft.chat_phone_placeholder} onChange={(e) => setField('chat_phone_placeholder', e.target.value)} /></label>
                <label className={labelClass}>Ayuda del mensaje<input className={fieldClass} maxLength={180} value={draft.chat_input_placeholder} onChange={(e) => setField('chat_input_placeholder', e.target.value)} /></label>
                <label className={labelClass}>Estado mientras responde<input className={fieldClass} maxLength={100} value={draft.chat_loading_label} onChange={(e) => setField('chat_loading_label', e.target.value)} /></label>
                <label className={labelClass}>Error al conectar<input className={fieldClass} maxLength={220} value={draft.chat_error_message} onChange={(e) => setField('chat_error_message', e.target.value)} /></label>
                <label className={labelClass}>Botón de envío<input className={fieldClass} maxLength={100} value={draft.chat_send_label} onChange={(e) => setField('chat_send_label', e.target.value)} /></label>
                <label className={`${labelClass} sm:col-span-2`}>Ayuda al adjuntar una imagen<input className={fieldClass} maxLength={160} value={draft.chat_upload_title} onChange={(e) => setField('chat_upload_title', e.target.value)} /></label>
                <label className={`${labelClass} sm:col-span-2`}>Ayuda en la página independiente del asistente<input className={fieldClass} maxLength={220} value={draft.chat_fullpage_hint} onChange={(e) => setField('chat_fullpage_hint', e.target.value)} /></label>
              </fieldset>
            </details>
          </details>

          <div className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-5">
            <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-5 text-sm font-semibold text-zinc-950 hover:bg-amber-300"><Save className="h-4 w-4"/>Guardar contenido web</button>
            <a href="/about" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 px-4 text-sm text-zinc-200"><ExternalLink className="h-4 w-4"/>Ver Sobre nosotros</a>
            {on('blog') && <a href="/blog" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 px-4 text-sm text-zinc-200"><ExternalLink className="h-4 w-4"/>Ver Blog</a>}
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
        <details className="cms-accordion"><summary className="cms-accordion-summary">Sobre nosotros<span>Edita tu presentación, historia y foto.</span></summary>
        <p className="mb-5 text-sm text-zinc-400">La página se publica con la información que guardes aquí. La biografía queda pendiente hasta que la escribas.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>Título de la página<input className={fieldClass} maxLength={180} value={draft.about_title} onChange={(e) => setField('about_title', e.target.value)} /></label>
          <label className={labelClass}>Presentación breve<input className={fieldClass} maxLength={300} value={draft.about_subtitle} onChange={(e) => setField('about_subtitle', e.target.value)} /></label>
          <label className={`${labelClass} sm:col-span-2`}>Tu historia, enfoque y experiencia<textarea className={fieldClass} rows={8} maxLength={10000} value={draft.about_body} onChange={(e) => setField('about_body', e.target.value)} placeholder="Escribe aquí tu presentación. Puedes separar párrafos con una línea en blanco." /></label>
          <label className={`${labelClass} sm:col-span-2`}>Foto de Sobre nosotros<select className={fieldClass} value={draft.about_photo_id ?? ''} onChange={(e) => setField('about_photo_id', e.target.value ? Number(e.target.value) : null)}><option value="">Sin foto</option>{photos.map((photo) => <option key={photo.id} value={photo.id}>{photo.original_name}</option>)}</select></label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button type="button" onClick={() => void onSave()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-5 text-sm font-semibold text-zinc-950"><Save className="h-4 w-4"/>Guardar contenido web</button><p className="text-xs text-zinc-500">La presentación y el contacto quedan guardados con este botón.</p></div>
        </div>
        </details>
      </section>

      {on('blog') && <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
        <details className="cms-accordion"><summary className="cms-accordion-summary">Blog · Entradas<span>Edita la página y administra borradores y publicaciones.</span></summary>
        <div className="mb-5 flex justify-end"><button type="button" onClick={resetPost} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-zinc-800 px-3 text-sm text-white hover:bg-zinc-700"><Plus className="h-4 w-4"/>Nueva entrada</button></div>
        <label className={`${labelClass} mb-4 block`}>Título de la página Blog<input className={fieldClass} maxLength={180} value={draft.blog_title} onChange={(e) => setField('blog_title', e.target.value)} /></label>
        <label className={`${labelClass} mb-5 block`}>Introducción de la página Blog<input className={fieldClass} maxLength={500} value={draft.blog_intro} onChange={(e) => setField('blog_intro', e.target.value)} /></label>
        {postStatus && <p role={postStatusIsError ? 'alert' : 'status'} className={`mb-4 text-sm ${postStatusIsError ? 'text-red-300' : 'text-emerald-300'}`}>{postStatus}</p>}
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="min-w-0 space-y-2">
            {posts.length === 0 && <p className="rounded-xl border border-dashed border-zinc-700 p-5 text-sm text-zinc-400">Todavía no hay entradas. Crea un artículo para empezar.</p>}
            {posts.map((post) => <article key={post.id} className="flex gap-3 rounded-xl border border-zinc-800 p-3">
              {post.cover_image_url ? <img src={post.cover_image_url} alt="" className="h-16 w-20 rounded-lg object-cover"/> : <div className="grid h-16 w-20 place-items-center rounded-lg bg-zinc-800"><ImagePlus className="h-5 w-5 text-zinc-500"/></div>}
              <div className="min-w-0 flex-1"><p className="truncate font-medium text-white">{post.title}</p><p className="mt-1 text-xs text-zinc-400">{post.is_published ? 'Publicado' : 'Borrador'}{post.category ? ` · ${post.category}` : ''}</p><div className="mt-2 flex gap-3"><button type="button" onClick={() => editPost(post)} className="text-xs font-semibold text-amber-300 hover:underline">Editar</button>{post.is_published && <a href={`/blog/${post.slug}`} target="_blank" rel="noreferrer" className="text-xs text-zinc-300 hover:underline">Ver</a>}<button type="button" onClick={() => void deletePost(post)} className="text-xs text-red-300 hover:underline">Eliminar</button></div></div>
            </article>)}
          </div>
          <form onSubmit={(event) => void savePost(event)} className="space-y-3 rounded-xl border border-zinc-800 p-4">
            <h3 className="font-semibold text-white">{editingPost ? 'Editar entrada' : 'Nueva entrada'}</h3>
            <label className={labelClass}>Título<input className={fieldClass} required maxLength={220} value={postDraft.title} onChange={(e) => setPostDraft((current) => ({ ...current, title: e.target.value }))} /></label>
            <label className={labelClass}>Enlace<input className={fieldClass} maxLength={170} value={postDraft.slug} onChange={(e) => setPostDraft((current) => ({ ...current, slug: e.target.value }))} placeholder="Se genera a partir del título si se deja vacío" /></label>
            <label className={labelClass}>Categoría opcional<input className={fieldClass} maxLength={100} value={postDraft.category} onChange={(e) => setPostDraft((current) => ({ ...current, category: e.target.value }))} /></label>
            <label className={labelClass}>Resumen<textarea className={fieldClass} rows={2} maxLength={500} value={postDraft.excerpt} onChange={(e) => setPostDraft((current) => ({ ...current, excerpt: e.target.value }))} /></label>
            <label className={labelClass}>Foto de portada<select className={fieldClass} value={postDraft.cover_photo_id} onChange={(e) => setPostDraft((current) => ({ ...current, cover_photo_id: e.target.value }))}><option value="">Sin foto</option>{photos.map((photo) => <option key={photo.id} value={photo.id}>{photo.original_name}</option>)}</select></label>
            <label className={labelClass}>Contenido<textarea className={fieldClass} rows={9} maxLength={50000} value={postDraft.body} onChange={(e) => setPostDraft((current) => ({ ...current, body: e.target.value }))} /></label>
            <label className="flex min-h-11 items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={postDraft.is_published} onChange={(e) => setPostDraft((current) => ({ ...current, is_published: e.target.checked }))} className="h-4 w-4 accent-amber-400"/>Publicar esta entrada</label>
            <div className="flex flex-wrap gap-2"><button disabled={postBusy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950 disabled:opacity-50">{postBusy ? 'Guardando…' : <><Check className="h-4 w-4"/>Guardar entrada</>}</button>{(editingPost || postDraft.title) && <button type="button" onClick={resetPost} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 px-3 text-sm text-zinc-300"><X className="h-4 w-4"/>Limpiar</button>}</div>
          </form>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3"><button type="button" onClick={() => void onSave()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-5 text-sm font-semibold text-zinc-950"><Save className="h-4 w-4"/>Guardar contenido web</button><p className="text-xs text-zinc-500">Incluye el título y la introducción del Blog.</p></div>
        <p className="mt-5 text-xs text-zinc-500">El contenido se muestra como texto y respeta los saltos de párrafo. Solo las fotos ya destacadas en el portfolio se pueden elegir para mantener una selección pública.</p>
        </details>
      </section>}
      </div>
      {(ancha || viendo) && <aside aria-label="Vista previa" className="xl:sticky xl:top-24"><VistaPrevia borrador={draft} /></aside>}
      </div>
    </div>
  );
}
