import { Phone, PhoneOff } from 'lucide-react';
import { FOCUS_RING } from '../../ui/styles';

interface Props {
  studioName: string;
  onAccept: () => void;
  onDecline: () => void;
}

/** Solicitud de llamada del estudio: se ve aunque el chat esté cerrado. */
export function WebCallInvite({ studioName, onAccept, onDecline }: Props) {
  return (
    <div
      role="alertdialog"
      aria-label="Solicitud de llamada"
      className="fixed right-4 bottom-4 z-[70] w-[calc(100vw-2rem)] max-w-sm rounded-ui border border-ui-border bg-ui-surface p-4 font-ui text-ui-text shadow-ui"
    >
      <p className="text-sm font-semibold">{studioName} te está llamando</p>
      <p className="mt-0.5 text-xs text-ui-muted">Esta llamada puede ser grabada.</p>
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onAccept}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-ui-sm bg-emerald-500 px-4 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 ${FOCUS_RING}`}
        >
          <Phone aria-hidden="true" className="h-4 w-4" />
          Aceptar
        </button>
        <button
          type="button"
          onClick={onDecline}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-ui-sm bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500 ${FOCUS_RING}`}
        >
          <PhoneOff aria-hidden="true" className="h-4 w-4" />
          Rechazar
        </button>
      </div>
    </div>
  );
}
