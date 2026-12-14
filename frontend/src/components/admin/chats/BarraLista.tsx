import { Bell, Clock, ExternalLink, FlaskConical, MessageCircle } from 'lucide-react';
import { esAtencion } from '../../../api';
import { useAvisosPush } from './useAvisosPush';

type Props = {
  standalone: boolean;
  connected: boolean;
  total: number;
  simulatorOpen: boolean;
  onToggleSimulator: () => void;
  autoOpen: boolean;
  onToggleAuto: () => void;
};

export function BarraLista({ standalone, connected, total, simulatorOpen, onToggleSimulator, autoOpen, onToggleAuto }: Props) {
  const { pushEnabled, pushBusy, enablePush, disablePush } = useAvisosPush();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3.5 py-2.5">
      <div className="flex items-center gap-2">
        <MessageCircle className="h-4 w-4 text-emerald-400" />
        <h3 className="text-sm font-bold text-white">Chats</h3>
        <span role="status" className={`inline-flex items-center gap-1 text-xs font-medium ${connected ? 'text-emerald-400' : 'text-amber-400'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} aria-hidden="true" /> {connected ? 'En vivo' : 'Reconectando…'}
        </span>
        <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-300">{total}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {!standalone && (
          <a href="/admin-chat" target="_blank" rel="noopener noreferrer" aria-label="Abrir bandeja en una pestaña aparte" title="Abrir bandeja independiente" className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-zinc-700 px-2 py-1 text-xs font-semibold text-zinc-300 hover:bg-zinc-800">
            <ExternalLink className="h-3 w-3" /><span className="hidden sm:inline">Abrir aparte</span>
          </a>
        )}
        <button type="button" disabled={pushBusy} onClick={() => (pushEnabled ? void disablePush() : void enablePush())} title="Avisarme de mensajes nuevos" className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold ${pushEnabled ? 'bg-emerald-500/15 text-emerald-300' : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'}`}>
          <Bell className="h-3 w-3" /> {pushBusy ? '...' : pushEnabled ? 'Avisos activos' : 'Activar avisos'}
        </button>
        {!esAtencion() && (
          <button type="button" onClick={onToggleAuto} aria-expanded={autoOpen} title="Saludo, ausencia y horario" className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition ${autoOpen ? 'bg-emerald-500 text-zinc-950' : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'}`}>
            <Clock className="h-3 w-3" /> Automáticos
          </button>
        )}
        {!esAtencion() && (
          <button type="button" onClick={onToggleSimulator} className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition ${simulatorOpen ? 'bg-emerald-500 text-zinc-950' : 'border border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800'}`}>
            <FlaskConical className="h-3 w-3" /> Simulador
          </button>
        )}
      </div>
    </div>
  );
}
