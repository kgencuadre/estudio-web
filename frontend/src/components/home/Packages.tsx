import { Check } from 'lucide-react';
import { buttonClass } from '../../ui/Button';
import { Section } from './Section';
import { formatPrice, type StudioData } from './types';

export function Packages({ studio, onChoose }: { studio: StudioData; onChoose: (packageId: string) => void }) {
  const { content, currency, packages } = studio;
  if (packages.length === 0) return null;
  return (
    <Section id="paquetes" title={content.packages_title} intro={content.packages_description}>
      <ul className="grid gap-6 pt-2 md:grid-cols-[repeat(auto-fit,minmax(17rem,1fr))]">
        {packages.map((pkg) => (
          <li key={pkg.id} className={`relative flex flex-col rounded-ui border bg-ui-surface p-6 ${pkg.is_popular ? 'border-ui-brand-text shadow-ui' : 'border-ui-border'}`}>
            {pkg.is_popular && <span className="absolute -top-3 right-5 rounded-full bg-ui-brand px-3 py-0.5 text-xs font-bold text-ui-on-brand">{content.popular_package_label}</span>}
            {pkg.photo_url && <img src={pkg.photo_url} alt="" loading="lazy" className="mb-4 aspect-[4/3] w-full rounded-ui object-cover" />}
            <h3 className="text-lg font-semibold">{pkg.name}</h3>
            {(pkg.category || pkg.duration_minutes || pkg.stock === 0) && (
              <p className="mt-1 text-xs text-ui-muted">
                {[pkg.category, pkg.duration_minutes ? `${pkg.duration_minutes} min` : '', pkg.stock === 0 ? 'Agotado' : ''].filter(Boolean).join(' · ')}
              </p>
            )}
            <p className="mt-2 text-3xl font-bold text-ui-brand-text">{formatPrice(currency, pkg.price)}</p>
            <p className="mt-3 text-sm text-ui-muted">{pkg.description}</p>
            {!pkg.deliverables.trim() ? <div className="mb-6" /> : (
              <ul className="mt-5 mb-6 space-y-2 border-t border-ui-border pt-4 text-sm">
                {pkg.deliverables.split(',').map((item) => item.trim()).filter(Boolean).map((item, index) => (
                  <li key={`${item}-${index}`} className="flex items-start gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ui-brand-text" /><span>{item}</span></li>
                ))}
              </ul>
            )}
            <a href="#reservar" onClick={() => onChoose(String(pkg.id))} aria-label={`${content.package_cta_label}: ${pkg.name}`} className={`mt-auto ${buttonClass(pkg.is_popular ? 'primary' : 'secondary')}`}>{content.package_cta_label}</a>
          </li>
        ))}
      </ul>
      {content.packages_note && <p className="mt-6 text-center text-xs text-ui-muted">{content.packages_note}</p>}
    </Section>
  );
}
