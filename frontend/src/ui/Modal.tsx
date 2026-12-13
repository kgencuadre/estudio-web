import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

const PLACEMENTS = {
  center: 'm-auto w-[calc(100%-2rem)] max-w-md rounded-ui',
  // Hoja inferior: pegada abajo en el celular, centrada en pantallas anchas.
  sheet: 'mx-auto mt-auto mb-0 w-full max-w-full rounded-t-ui sm:mb-auto sm:max-w-md sm:rounded-ui',
};

/** El <dialog> nativo atrapa el foco, cierra con Escape y devuelve el foco al botón que lo abrió. */
export function Modal({ open, title, onClose, placement = 'center', children }: { open: boolean; title: string; onClose: () => void; placement?: keyof typeof PLACEMENTS; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className={`ui-dialog overscroll-contain max-h-[90dvh] overflow-y-auto border border-ui-border bg-ui-surface p-0 font-ui text-ui-text shadow-ui-lg backdrop:bg-black/60 ${PLACEMENTS[placement]}`}
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="pt-2 font-ui-display text-xl">{title}</h2>
          <Button variant="quiet" aria-label="Cerrar" onClick={onClose}><X className="h-5 w-5" aria-hidden="true" /></Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
