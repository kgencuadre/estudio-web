import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { Avisos } from './useAvisos';

export function Toast({ toast, setToast }: Pick<Avisos, 'toast' | 'setToast'>) {
  const ref = useRef<HTMLDivElement>(null);

  // Como popover, el aviso queda por encima también de las ventanas abiertas.
  useEffect(() => {
    const aviso = ref.current;
    if (!aviso) return;
    if (aviso.matches(':popover-open')) aviso.hidePopover();
    if (toast) aviso.showPopover();
  }, [toast]);

  return (
    <div
      ref={ref}
      popover="manual"
      role={toast?.type === 'error' ? 'alert' : 'status'}
      className={`fixed inset-auto right-5 bottom-5 m-0 items-center gap-1 rounded-2xl border py-1 pr-1 pl-4 text-xs font-semibold shadow-2xl backdrop-blur-md max-lg:bottom-20 [&:popover-open]:flex ${
        toast?.type === 'error'
          ? 'border-red-500/40 bg-red-950/90 text-red-200'
          : 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
      }`}
    >
      {toast && (
        <>
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Cerrar aviso" className="inline-flex h-11 w-11 shrink-0 items-center justify-center opacity-70 hover:opacity-100">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
