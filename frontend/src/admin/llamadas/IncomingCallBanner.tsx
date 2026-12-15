import { Mic, MicOff, Phone, PhoneOff, X } from 'lucide-react';
import { formatDuration } from '../../components/chat/useWebCall';
import type { IncomingCall } from './useAdminCall';

interface Props {
  incoming: IncomingCall | null;
  active: IncomingCall | null;
  muted: boolean;
  elapsed: number;
  notice: string;
  onAccept: () => void;
  onReject: () => void;
  onHangup: () => void;
  onToggleMute: () => void;
  onDismissNotice: () => void;
}

export function IncomingCallBanner({
  incoming,
  active,
  muted,
  elapsed,
  notice,
  onAccept,
  onReject,
  onHangup,
  onToggleMute,
  onDismissNotice,
}: Props) {
  if (!incoming && !active && !notice) return null;

  return (
    <div
      role={incoming ? 'alertdialog' : 'status'}
      aria-label="Llamada web"
      className="fixed top-4 right-4 z-[70] w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-zinc-700 bg-zinc-900 p-4 text-white shadow-2xl"
    >
      {incoming && (
        <div className="space-y-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">Llamada entrante desde la web</p>
            <p className="mt-0.5 text-sm font-bold text-white">{incoming.caller_name}</p>
            {incoming.phone && <p className="text-xs text-zinc-300">{incoming.phone}</p>}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAccept}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <Phone aria-hidden="true" className="h-4 w-4" />
              Contestar
            </button>
            <button
              type="button"
              onClick={onReject}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500"
            >
              <PhoneOff aria-hidden="true" className="h-4 w-4" />
              Rechazar
            </button>
          </div>
        </div>
      )}

      {!incoming && active && (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-emerald-300">
              {active.calling ? 'Llamando… esperando respuesta' : `En llamada · ${formatDuration(elapsed)}`}
            </p>
            <p className="truncate text-xs text-zinc-300">{active.caller_name}{active.phone ? ` · ${active.phone}` : ''}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Activar micrófono' : 'Silenciar micrófono'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-700 text-white hover:bg-zinc-800"
            >
              {muted ? <MicOff aria-hidden="true" className="h-4 w-4" /> : <Mic aria-hidden="true" className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onHangup}
              aria-label="Colgar llamada"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-sm font-semibold text-white hover:bg-rose-500"
            >
              <PhoneOff aria-hidden="true" className="h-4 w-4" />
              Colgar
            </button>
          </div>
        </div>
      )}

      {!incoming && !active && notice && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-zinc-200">{notice}</p>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Cerrar aviso"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
