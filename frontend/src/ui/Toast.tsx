import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

const DISMISS_MS = 6000;
const TONES = { success: 'border-ui-success', danger: 'border-ui-danger' };

/** La zona de avisos queda siempre montada para que el lector de pantalla anuncie lo nuevo. */
export function Toast({ message, tone = 'success', onClose }: { message: string; tone?: keyof typeof TONES; onClose: () => void }) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    // Los errores no se van solos: hay que poder leerlos con calma.
    if (!message || tone === 'danger') return undefined;
    const timer = window.setTimeout(() => close.current(), DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [message, tone]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-4">
      {message && (
        <div className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-ui border-l-4 bg-ui-surface-2 py-2 pr-2 pl-4 font-ui text-sm text-ui-text shadow-ui-lg ${TONES[tone]}`}>
          <p className="flex-1">{message}</p>
          <Button variant="quiet" aria-label="Cerrar aviso" onClick={onClose}><X className="h-5 w-5" aria-hidden="true" /></Button>
        </div>
      )}
    </div>
  );
}
