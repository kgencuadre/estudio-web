import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { ChatWidget } from '../components/ChatWidget';
import { useOverForm } from '../components/chat/useOverForm';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { navLabels } from '../components/siteNav';
import { BlogPreview } from '../components/home/BlogPreview';
import { Booking, EMPTY_BOOKING } from '../components/home/Booking';
import { Faq } from '../components/home/Faq';
import { Hero } from '../components/home/Hero';
import { Packages } from '../components/home/Packages';
import { Steps } from '../components/home/Steps';
import { Testimonials } from '../components/home/Testimonials';
import { useStudio } from '../components/home/useStudio';
import { Works } from '../components/home/Works';
import { Button } from '../ui/Button';

export function HomePage() {
  const { studio, posts, status, reload } = useStudio();
  const [form, setForm] = useState(EMPTY_BOOKING);
  const { content } = studio;
  const overForm = useOverForm();
  const whatsapp = content.contact_phone.replace(/\D/g, '');

  return (
    <div className="min-h-screen overflow-x-hidden bg-ui-bg pb-20 font-ui text-ui-text">
      <SiteHeader studioName={studio.studio_name} activePage="home" labels={navLabels(content)} hidePortfolio={studio.portfolio.length === 0} />

      <main>
        {status === 'error' && (
          <div role="alert" className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-3 px-5 py-4 text-sm">
            No pudimos cargar la información. <Button variant="secondary" onClick={reload}>Reintentar</Button>
          </div>
        )}
        <Hero studio={studio} />
        <Steps content={content} />
        <Packages studio={studio} onChoose={(package_id) => setForm((current) => ({ ...current, package_id, step: 'when' }))} />
        <Works studio={studio} />
        <Testimonials content={content} />
        <BlogPreview content={content} posts={posts} />
        <Faq content={content} />
        <Booking studio={studio} form={form} onChange={setForm} />
      </main>

      <SiteFooter studioName={studio.studio_name} contactPhone={content.contact_phone} contactEmail={content.contact_email} instagramUrl={content.instagram_url} locationText={content.location_text} labels={navLabels(content)} />

      <ChatWidget studioName={studio.studio_name} greeting={content.chat_greeting} buttonLabel={content.chat_button_label} statusLabel={content.chat_status_label} phoneLabel={content.chat_phone_label} phonePlaceholder={content.chat_phone_placeholder} inputPlaceholder={content.chat_input_placeholder} loadingLabel={content.chat_loading_label} errorMessage={content.chat_error_message} sendLabel={content.chat_send_label} uploadTitle={content.chat_upload_title} fullPageHint={content.chat_fullpage_hint} callsEnabled={content.web_calls_enabled ?? true} />
      {whatsapp && !overForm && (
        <a
          href={`https://wa.me/${whatsapp}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Contactar por WhatsApp"
          className="fixed bottom-5 left-4 z-50 inline-flex h-12 w-12 items-center justify-center rounded-full border border-emerald-300/30 bg-emerald-500 text-white shadow-lg transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 sm:left-5"
        >
          <MessageSquare className="h-5 w-5" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
