import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../api';
import { on } from '../../lib/modules';
import { DEFAULT_SITE_CONTENT, type BlogPostData } from '../admin/WebsiteContentTab';
import type { StudioData } from './types';
import { useBorradorPrevio } from '../useVistaPrevia';

const EMPTY_STUDIO: StudioData = { studio_name: '', currency: '$', packages: [], portfolio: [], content: DEFAULT_SITE_CONTENT };

const setMeta = (selector: string, value?: string) => {
  const meta = document.querySelector<HTMLMetaElement>(selector);
  if (meta && value) meta.content = value;
};

function describePage({ studio_name, public_description }: StudioData) {
  const title = studio_name;
  document.title = title;
  setMeta('meta[property="og:title"]', title);
  setMeta('meta[name="description"]', public_description);
  setMeta('meta[property="og:description"]', public_description);
}

export function useStudio() {
  const [studio, setStudio] = useState<StudioData>(EMPTY_STUDIO);
  const [posts, setPosts] = useState<BlogPostData[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(() => {
    setStatus('loading');
    apiFetch<StudioData>('/api/studio')
      .then((data) => {
        setStudio(data);
        describePage(data);
        setStatus('ready');
      })
      .catch((error) => {
        console.error('No se pudo cargar la portada', error);
        setStatus('error');
      });
    // Sin entradas de blog la portada sigue completa: la sección solo se oculta.
    if (on('blog')) apiFetch<BlogPostData[]>('/api/blog').then(setPosts).catch((error) => console.error('No se pudo cargar el blog', error));
  }, []);

  useEffect(load, [load]);

  const borrador = useBorradorPrevio();
  const visible = useMemo<StudioData>(() => borrador
    ? { ...studio, studio_name: borrador.studio_name, public_description: borrador.public_description, currency: borrador.currency, content: borrador }
    : studio, [studio, borrador]);

  return { studio: visible, posts, status, reload: load };
}
