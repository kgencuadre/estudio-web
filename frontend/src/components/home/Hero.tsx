import { buttonClass } from '../../ui/Button';
import type { StudioData } from './types';

export function Hero({ studio }: { studio: StudioData }) {
  const { content, portfolio } = studio;
  const featured = portfolio.find((photo) => photo.id === content.hero_photo_id) ?? portfolio[0];
  const image = content.hero_photo_url || featured?.url;
  return (
    <section className={`mx-auto grid w-full max-w-6xl items-center gap-8 px-5 py-(--ui-space-section) sm:px-6 ${image ? 'md:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] md:gap-12' : 'max-w-3xl text-center'}`}>
      <div className="min-w-0">
        <p className="mb-4 text-xs font-bold uppercase tracking-widest text-ui-brand-text">{content.hero_kicker}</p>
        <h1 className={`font-ui-display leading-[1.05] tracking-tight text-balance ${image ? 'text-(length:--ui-text-3xl) md:text-[clamp(2.75rem,5.5vw,5rem)]' : 'text-(length:--ui-text-2xl)'}`}>{content.hero_title}</h1>
        <p className={`mt-6 max-w-[46ch] text-base leading-relaxed text-ui-muted sm:text-lg ${image ? '' : 'mx-auto'}`}>{content.public_description}</p>
        <div className={`mt-8 flex flex-wrap gap-3 ${image ? '' : 'justify-center'}`}>
          <a href="#reservar" className={buttonClass('primary')}>{content.hero_contact_cta}</a>
          {portfolio.length > 0 && <a href="#portafolio" className={buttonClass('secondary')}>{content.hero_portfolio_cta}</a>}
        </div>
      </div>
      {image && (
        <figure className="relative m-0 h-[min(110vw,32rem)] overflow-hidden rounded-ui md:h-[clamp(24rem,55vw,40rem)]">
          <img src={image} alt={featured?.original_name || 'Fotografía destacada'} fetchPriority="high" decoding="async" className="h-full w-full object-cover" />
          {content.hero_caption && <figcaption className="absolute right-0 bottom-0 max-w-full rounded-tl-ui-sm bg-ui-bg px-4 py-2 font-ui-display text-sm text-ui-muted">{content.hero_caption}</figcaption>}
        </figure>
      )}
    </section>
  );
}
