import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';
import type { BlogPostData } from '../admin/WebsiteContentTab';

interface BlogState { posts: BlogPostData[]; post: BlogPostData | null; status: 'loading' | 'ready' | 'error' }

const LOADING: BlogState = { posts: [], post: null, status: 'loading' };

/** La lista de entradas, o una sola cuando la dirección lleva su nombre. */
export function useBlog(slug?: string): BlogState {
  const [state, setState] = useState<BlogState>(LOADING);
  useEffect(() => {
    let live = true;
    setState(LOADING);
    const request = slug
      ? apiFetch<BlogPostData>(`/api/blog/${encodeURIComponent(slug)}`).then((post) => ({ posts: [], post, status: 'ready' as const }))
      : apiFetch<BlogPostData[]>('/api/blog').then((posts) => ({ posts, post: null, status: 'ready' as const }));
    request
      .then((next) => { if (live) setState(next); })
      .catch((error) => {
        console.warn('No se pudo cargar el blog.', error);
        if (live) setState({ ...LOADING, status: 'error' });
      });
    return () => { live = false; };
  }, [slug]);
  return state;
}

export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('es-CL', { dateStyle: 'long' }).format(date);
}
