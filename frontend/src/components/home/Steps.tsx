import type { SiteContentData } from '../admin/WebsiteContentTab';
import { Section } from './Section';

export function Steps({ content }: { content: SiteContentData }) {
  if (content.process_items.length === 0) return null;
  return (
    <Section id="como-funciona" title={content.process_title}>
      <ol className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
        {content.process_items.map((item, index) => (
          <li key={`${item.title}-${index}`} className="rounded-ui border border-ui-border bg-ui-surface p-6">
            <span className="text-xs font-bold tracking-widest text-ui-brand-text">{String(index + 1).padStart(2, '0')}</span>
            <h3 className="mt-2 text-lg font-semibold">{item.title}</h3>
            <p className="mt-2 text-sm text-ui-muted">{item.description}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
