import type { SiteContentData } from '../admin/WebsiteContentTab';
import { Section } from './Section';

export function Testimonials({ content }: { content: SiteContentData }) {
  const items = content.testimonials ?? [];
  if (items.length === 0) return null;
  return (
    <Section id="opiniones" title={content.testimonials_title}>
      <ul className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(17rem,1fr))]">
        {items.map((item, index) => (
          <li key={`${item.author}-${index}`} className="rounded-ui border border-ui-border bg-ui-surface p-6">
            <figure className="flex h-full flex-col justify-between gap-4">
              <blockquote className="font-ui-display text-lg leading-relaxed">«{item.text}»</blockquote>
              <figcaption className="text-sm font-semibold text-ui-muted">{item.author}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </Section>
  );
}
