import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Article } from '../components/blog/Article';
import { PostGrid } from '../components/blog/PostGrid';
import { useBlog } from '../components/blog/useBlog';
import { PublicPage } from '../components/PublicPage';
import { usePublicStudio } from '../components/usePublicStudio';
import { pageTitle } from '../components/pageTitle';

export function BlogPage() {
  const { slug } = useParams<{ slug: string }>();
  const studio = usePublicStudio();
  const { posts, post, status } = useBlog(slug);
  const content = studio?.content;
  const title = content?.blog_title || 'Blog';

  useEffect(() => {
    if (studio) document.title = pageTitle(post?.title ?? title, studio.studio_name);
  }, [post, title, studio]);

  return (
    <PublicPage studio={studio} activePage="blog">
      {slug ? <Article post={post} failed={status === 'error'} content={content} /> : (
        <>
          <p className="text-xs font-bold uppercase tracking-widest text-ui-brand-text">{studio?.studio_name}</p>
          <h1 className="mt-4 font-ui-display text-(length:--ui-text-2xl) text-balance">{title}</h1>
          {content?.blog_intro && <p className="mt-4 max-w-2xl text-(length:--ui-text-lg) text-ui-muted">{content.blog_intro}</p>}
          {status === 'error' && <p role="alert" className="mt-8 rounded-ui border border-ui-danger p-5 text-sm">{content?.blog_error_label || 'No pudimos cargar las entradas en este momento.'}</p>}
          {status === 'ready' && posts.length === 0 && <p className="mt-8 rounded-ui border border-dashed border-ui-border-strong p-8 text-ui-muted">{content?.blog_empty_label || 'Todavía no hay artículos publicados.'}</p>}
          {posts.length > 0 && <PostGrid posts={posts} content={content} />}
        </>
      )}
    </PublicPage>
  );
}
