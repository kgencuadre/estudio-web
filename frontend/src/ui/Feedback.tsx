import type { ReactNode } from 'react';

export function Skeleton({ lines = 3, label = 'Cargando' }: { lines?: number; label?: string }) {
  return (
    <div role="progressbar" aria-label={label} className="flex animate-pulse flex-col gap-3 motion-reduce:animate-none">
      {Array.from({ length: lines }, (_, index) => <div key={index} className="h-4 rounded-ui-sm bg-ui-surface-2 last:w-2/3" />)}
    </div>
  );
}

export function EmptyState({ title, message, icon, action }: { title: string; message?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-ui border border-dashed border-ui-border-strong p-6 text-center font-ui">
      {icon && <span aria-hidden="true" className="text-ui-muted">{icon}</span>}
      <p className="text-base font-semibold text-ui-text">{title}</p>
      {message && <p className="text-sm text-ui-muted">{message}</p>}
      {action}
    </div>
  );
}
