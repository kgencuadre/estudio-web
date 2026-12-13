import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { buttonClass } from '../../ui/Button';
import type { BlogPostData, SiteContentData } from '../admin/WebsiteContentTab';
import { formatDate } from './useBlog';

export function Article({ post, failed, content }: { post: BlogPostData | null; failed: boolean; content?: SiteContentData }) {
  return (
    <div className="max-w-3xl">
      <Link to="/blog" className={`${buttonClass('quiet')} -ml-4`}><ArrowLeft aria-hidden="true" className="h-4 w-4" />{content?.blog_back_label || 'Volver al blog'}</Link>
      {failed && <p role="alert" className="mt-6 rounded-ui border border-ui-danger p-5 text-sm">{content?.blog_post_error_label || 'No pudimos abrir esta entrada.'}</p>}
      {post && (
        <article className="mt-6">
          <p className="text-xs font-bold uppercase tracking-widest text-ui-brand-text">{[post.category, formatDate(post.updated_at)].filter(Boolean).join(' · ')}</p>
          <h1 className="mt-4 break-words font-ui-display text-(length:--ui-text-2xl) text-balance">{post.title}</h1>
          {post.excerpt && <p className="mt-5 text-(length:--ui-text-lg) text-ui-muted">{post.excerpt}</p>}
          {post.cover_image_url && <img src={post.cover_image_url} alt="" fetchPriority="high" className="my-8 max-h-[620px] w-full rounded-ui object-cover" />}
          <p className="mt-7 whitespace-pre-line break-words leading-loose">{post.body}</p>
          <Link to="/blog" className={`${buttonClass('secondary')} mt-10`}>{content?.blog_more_label || 'Más entradas'} <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
        </article>
      )}
    </div>
  );
}
