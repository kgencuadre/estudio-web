import { Link } from 'react-router-dom';
import { buttonClass } from '../../ui/Button';
import { FOCUS_RING } from '../../ui/styles';
import type { BlogPostData, SiteContentData } from '../admin/WebsiteContentTab';
import { Section } from './Section';

export function BlogPreview({ content, posts }: { content: SiteContentData; posts: BlogPostData[] }) {
  if (posts.length === 0) return null;
  return (
    <Section id="blog" title={content.blog_title} intro={content.blog_intro} action={<Link to="/blog" className={buttonClass('quiet')}>{content.home_blog_all_label}</Link>}>
      <div className="grid gap-4 md:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
        {posts.slice(0, 3).map((post) => (
          <Link key={post.id} to={`/blog/${post.slug}`} className={`overflow-hidden rounded-ui border border-ui-border bg-ui-surface ${FOCUS_RING}`}>
            {post.cover_image_url && <img src={post.cover_image_url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />}
            <div className="p-5">
              {post.category && <p className="text-xs font-semibold uppercase tracking-widest text-ui-brand-text">{post.category}</p>}
              <h3 className="mt-2 text-lg font-semibold">{post.title}</h3>
              {post.excerpt && <p className="mt-2 line-clamp-3 text-sm text-ui-muted">{post.excerpt}</p>}
            </div>
          </Link>
        ))}
      </div>
    </Section>
  );
}
