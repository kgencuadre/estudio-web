import { Link } from 'react-router-dom';
import { FOCUS_RING } from '../../ui/styles';
import type { BlogPostData, SiteContentData } from '../admin/WebsiteContentTab';
import { formatDate } from './useBlog';

export function PostGrid({ posts, content }: { posts: BlogPostData[]; content?: SiteContentData }) {
  return (
    <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((post) => (
        <li key={post.id}>
          <Link to={`/blog/${post.slug}`} aria-label={post.title} className={`flex h-full flex-col overflow-hidden rounded-ui border border-ui-border bg-ui-surface hover:border-ui-border-strong ${FOCUS_RING}`}>
            {post.cover_image_url && <img src={post.cover_image_url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />}
            <div className="flex flex-1 flex-col p-5">
              {post.category && <p className="text-xs font-bold uppercase tracking-widest text-ui-brand-text">{post.category}</p>}
              <h2 className="mt-2 break-words text-(length:--ui-text-lg) font-semibold">{post.title}</h2>
              <p className="mt-1 text-xs text-ui-muted">{formatDate(post.updated_at)}</p>
              {post.excerpt && <p className="mt-3 line-clamp-4 text-sm text-ui-muted">{post.excerpt}</p>}
              <span className="mt-auto pt-4 text-sm font-semibold text-ui-brand-text">{content?.blog_read_label || 'Leer artículo'}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
