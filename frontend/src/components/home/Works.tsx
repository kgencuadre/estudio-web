import { useState } from 'react';
import { Instagram } from 'lucide-react';
import { buttonClass } from '../../ui/Button';
import { FOCUS_RING } from '../../ui/styles';
import { PhotoViewer } from '../PhotoViewer';
import { Section } from './Section';
import type { StudioData } from './types';

export function Works({ studio }: { studio: StudioData }) {
  const [index, setIndex] = useState<number | null>(null);
  const { content, portfolio } = studio;
  if (portfolio.length === 0) return null;
  // Cuatro u ocho fotos van de cuatro en cuatro; una última fila incompleta queda centrada.
  const columns = portfolio.length % 4 === 0 && portfolio.length % 3 !== 0 ? 'lg:w-[calc(25%-0.75rem)]' : 'lg:w-[calc((100%-2rem)/3)]';
  const instagram = content.instagram_url && (
    <a href={content.instagram_url} target="_blank" rel="noreferrer" className={buttonClass('quiet')}>
      <Instagram aria-hidden="true" className="h-4 w-4" /> {content.instagram_label || 'Instagram'}
    </a>
  );
  return (
    <Section id="portafolio" title={content.portfolio_title} intro={content.portfolio_description} action={instagram}>
      <div className="flex flex-wrap justify-center gap-3 sm:gap-4">
        {portfolio.map((photo, position) => (
          <button type="button" key={photo.id} onClick={() => setIndex(position)} aria-label={`Ampliar ${photo.original_name}`} className={`group aspect-[4/3] w-[calc(50%-0.375rem)] sm:w-[calc(50%-0.5rem)] ${columns} cursor-pointer overflow-hidden rounded-ui bg-ui-surface ${FOCUS_RING}`}>
            <img src={photo.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105 motion-reduce:transition-none" />
          </button>
        ))}
      </div>
      <PhotoViewer photos={portfolio} index={index} onChange={setIndex} />
    </Section>
  );
}
