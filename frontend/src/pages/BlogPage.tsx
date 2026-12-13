import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { apiFetch } from '../api';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import type { BlogPostData, SiteContentData } from '../components/admin/WebsiteContentTab';

interface StudioResponse { studio_name: string; content: SiteContentData }

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('es-CL', { dateStyle: 'long' }).format(date);
}

export function BlogPage() {
  const { slug } = useParams<{ slug: string }>();
  const [studio, setStudio] = useState<StudioResponse | null>(null);
  const [posts, setPosts] = useState<BlogPostData[]>([]);
  const [post, setPost] = useState<BlogPostData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setError(''); setPost(null); setPosts([]);
    const tasks: Promise<unknown>[] = [apiFetch<StudioResponse>('/api/studio').then((data) => { if (live) setStudio(data); })];
    if (slug) tasks.push(apiFetch<BlogPostData>(`/api/blog/${encodeURIComponent(slug)}`).then((data) => { if (live) setPost(data); }).catch((err) => { if (live) setError(err instanceof Error ? err.message : 'No encontramos esta entrada.'); }));
    else tasks.push(apiFetch<BlogPostData[]>('/api/blog').then((data) => { if (live) setPosts(data); }).catch((err) => { if (live) setError(err instanceof Error ? err.message : 'No se pudo cargar el blog.'); }));
    void Promise.all(tasks).then(() => {
      if (!live) return;
      document.title = slug ? `${slug} | Blog KG Encuadre` : `Blog | ${studio?.studio_name || 'KG Encuadre'}`;
    });
    return () => { live = false; };
  }, [slug]);

  useEffect(() => {
    if (post) document.title = `${post.title} | ${studio?.studio_name || 'KG Encuadre'}`;
    else if (!slug && studio) document.title = `Blog | ${studio.studio_name}`;
  }, [post, slug, studio]);

  const name = studio?.studio_name || 'KG Encuadre';
  const content = studio?.content;
  return <div className="kg-public-page">
    <SiteHeader studioName={name} activePage="blog" labels={{ about: content?.nav_about_label || 'About', blog: content?.nav_blog_label || 'Blog', portfolio: content?.nav_portfolio_label || 'Portfolio', client: content?.nav_client_label || 'Mis galerías', contact: content?.nav_contact_label || 'Contacto' }} />
    <main className="kg-page-content">
      {slug ? <>
        <Link to="/blog" className="inline-flex min-h-11 items-center gap-2 text-sm text-stone-600 hover:text-stone-950"><ArrowLeft className="h-4 w-4"/>{content?.blog_back_label || 'Volver al blog'}</Link>
        {error ? <p role="alert" className="mt-8 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{content?.blog_post_error_label || 'No pudimos abrir esta entrada.'}</p> : post && <article className="mx-auto mt-8 max-w-3xl">
          <p className="kg-page-eyebrow">{post.category || content?.blog_title || 'Blog'}{formatDate(post.updated_at) && ` · ${formatDate(post.updated_at)}`}</p>
          <h1 className="mt-4 text-4xl leading-tight sm:text-6xl">{post.title}</h1>
          {post.excerpt && <p className="mt-5 text-xl leading-relaxed text-stone-600">{post.excerpt}</p>}
          {post.cover_image_url && <img src={post.cover_image_url} alt="" fetchPriority="high" className="my-9 max-h-[620px] w-full object-cover"/>}
          <div className="kg-page-body text-base sm:text-lg">{post.body}</div>
          <Link to="/blog" className="mt-10 inline-flex min-h-11 items-center gap-2 font-semibold text-stone-800 hover:underline">{content?.blog_more_label || 'Más entradas'} <ArrowRight className="h-4 w-4"/></Link>
        </article>}
      </> : <>
        <p className="kg-page-eyebrow">{name} · {content?.blog_title || 'Blog'}</p>
        <h1 className="mt-4 text-5xl leading-tight sm:text-7xl">{content?.blog_title || 'Blog'}</h1>
        {content?.blog_intro && <p className="mt-4 max-w-2xl text-lg leading-relaxed text-stone-600">{content.blog_intro}</p>}
        {error ? <p role="alert" className="mt-8 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-stone-800">{content?.blog_error_label || 'No pudimos cargar las entradas en este momento.'}</p> : posts.length === 0 ? <p className="mt-8 rounded-2xl border border-dashed border-stone-300 p-8 text-stone-600">{content?.blog_empty_label || 'Todavía no hay artículos publicados.'}</p> : <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((item) => <article key={item.id} className="kg-article-card rounded-2xl">
            {item.cover_image_url && <img src={item.cover_image_url} alt="" loading="lazy"/>}
            <div className="p-5">{item.category && <p className="kg-page-eyebrow">{item.category}</p>}<h2 className="mt-2 text-2xl">{item.title}</h2><p className="mt-2 text-xs text-stone-500">{formatDate(item.updated_at)}</p>{item.excerpt && <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-stone-600">{item.excerpt}</p>}<Link to={`/blog/${item.slug}`} className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-stone-900 hover:underline">{content?.blog_read_label || 'Leer artículo'} <ArrowRight className="h-4 w-4"/></Link></div>
          </article>)}
        </div>}
      </>}
    </main>
    <SiteFooter studioName={name} contactPhone={content?.contact_phone || ''} contactEmail={content?.contact_email || ''} instagramUrl={content?.instagram_url || ''} locationText={content?.location_text || ''} labels={{ about: content?.nav_about_label || 'About', blog: content?.nav_blog_label || 'Blog', portfolio: content?.nav_portfolio_label || 'Portfolio', client: content?.nav_client_label || 'Mis galerías', contact: content?.nav_contact_label || 'Contacto' }}/>
  </div>;
}
