import type { ReactNode } from 'react';

/** Tarjeta centrada para entrar, pedir el enlace o elegir contraseña. */
export function AccessCard({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <section aria-labelledby="portal-title" className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-ui border border-ui-border bg-ui-surface p-6 shadow-ui">
      <h1 id="portal-title" className="font-ui-display leading-tight text-(length:--ui-text-2xl)">{title}</h1>
      <p className="text-sm text-ui-muted">{intro}</p>
      {children}
    </section>
  );
}

export function Problem({ text }: { text: string }) {
  return text ? <p role="alert" className="text-sm text-ui-danger">{text}</p> : null;
}
