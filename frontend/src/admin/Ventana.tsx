import { useLayoutEffect, useRef, type ReactNode } from 'react';

const CENTRADA = 'm-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg rounded-3xl border border-zinc-800';

interface Props {
  onClose: () => void;
  label?: string;
  labelledBy?: string;
  /** Posición y tamaño; por defecto, centrada. */
  forma?: string;
  /** Cerrar al tocar fuera. No en formularios: se perdería lo escrito. */
  cierraFuera?: boolean;
  children: ReactNode;
}

/** Ventana del panel sobre <dialog>: atrapa el foco, cierra con Escape y devuelve el foco al cerrarse. */
export function Ventana({ onClose, label, labelledBy, forma = CENTRADA, cierraFuera = false, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      aria-labelledby={labelledBy}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClose={() => { if (!ref.current?.open) onClose(); }}
      onClick={(event) => { if (cierraFuera && event.target === event.currentTarget) onClose(); }}
      className={`overflow-y-auto overscroll-contain bg-zinc-900 p-0 text-zinc-100 backdrop:bg-black/80 ${forma}`}
    >
      {children}
    </dialog>
  );
}
