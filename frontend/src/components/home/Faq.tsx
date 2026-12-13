import { FOCUS_RING } from '../../ui/styles';
import type { SiteContentData } from '../admin/WebsiteContentTab';
import { Section } from './Section';

export function Faq({ content }: { content: SiteContentData }) {
  if (content.faq_items.length === 0) return null;
  return (
    <Section id="preguntas" title={content.faq_title} narrow>
      <div className="divide-y divide-ui-border rounded-ui border border-ui-border bg-ui-surface px-5">
        {content.faq_items.map(({ question, answer }, index) => (
          <details key={`${question}-${index}`} className="group">
            <summary className={`flex min-h-(--ui-tap) cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium ${FOCUS_RING}`}>
              {question}<span aria-hidden="true" className="text-ui-brand-text group-open:rotate-45">＋</span>
            </summary>
            <p className="pb-4 pr-8 text-sm leading-relaxed text-ui-muted">{answer}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}
