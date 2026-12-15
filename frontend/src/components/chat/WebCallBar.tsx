import { Mic, MicOff, PhoneOff, X } from 'lucide-react';
import { FOCUS_RING } from '../../ui/styles';
import { formatDuration, type WebCallPhase } from './useWebCall';

interface Props {
  phase: WebCallPhase;
  muted: boolean;
  elapsed: number;
  notice: string;
  onToggleMute: () => void;
  onHangup: () => void;
  onDismiss: () => void;
}

export function WebCallBar({ phase, muted, elapsed, notice, onToggleMute, onHangup, onDismiss }: Props) {
  if (phase === 'idle') return null;

  const live = phase === 'connecting' || phase === 'ringing' || phase === 'active';
  const statusText =
    phase === 'connecting' ? 'Conectando micrófono…' :
    phase === 'ringing' ? 'Llamando…' :
    phase === 'active' ? `En llamada · ${formatDuration(elapsed)}` :
    notice || 'Llamada finalizada.';

  return (
    <div role="status" aria-live="polite" className="flex items-center justify-between gap-2 border-b border-ui-border bg-ui-surface-2 px-3 py-2 text-xs">
      <span className={`min-w-0 truncate font-medium ${phase === 'error' ? 'text-rose-400' : phase === 'active' ? 'text-ui-success' : 'text-ui-text'}`}>
        {statusText}
        {live && <span className="block text-[11px] font-normal text-ui-muted">Esta llamada puede ser grabada.</span>}
      </span>
      <div className="flex shrink-0 items-center gap-1">
        {phase === 'active' && (
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Activar micrófono' : 'Silenciar micrófono'}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-ui-sm border border-ui-border text-ui-text hover:bg-ui-surface ${FOCUS_RING}`}
          >
            {muted ? <MicOff aria-hidden="true" className="h-4 w-4" /> : <Mic aria-hidden="true" className="h-4 w-4" />}
          </button>
        )}
        {live ? (
          <button
            type="button"
            onClick={onHangup}
            aria-label="Colgar llamada"
            className={`inline-flex h-11 items-center gap-1.5 rounded-ui-sm bg-rose-600 px-3 font-semibold text-white hover:bg-rose-500 ${FOCUS_RING}`}
          >
            <PhoneOff aria-hidden="true" className="h-4 w-4" />
            <span>Colgar</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Cerrar aviso de llamada"
            className={`inline-flex h-11 w-11 items-center justify-center rounded-ui-sm text-ui-muted hover:bg-ui-surface ${FOCUS_RING}`}
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
