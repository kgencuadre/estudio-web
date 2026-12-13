import type { ReactNode } from 'react';

export function Section({ id, title, intro, action, narrow = false, children }: { id: string; title: string; intro?: string; action?: ReactNode; narrow?: boolean; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className={`mx-auto w-full scroll-mt-20 px-5 py-(--ui-space-section) sm:px-6 ${narrow ? 'max-w-3xl' : 'max-w-6xl'}`}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 id={`${id}-titulo`} className="font-ui-display text-(length:--ui-text-xl) text-balance">{title}</h2>
          {intro && <p className="mt-2 max-w-2xl text-ui-muted">{intro}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
