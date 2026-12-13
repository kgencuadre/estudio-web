import { X } from 'lucide-react';
import type { ChatsTabProps } from './comun';

type Props = Pick<ChatsTabProps, 'waSim' | 'setWaSim' | 'waLoading' | 'onSimulateWhatsApp' | 'igSim' | 'setIgSim' | 'igLoading' | 'onSimulateInstagram'> & {
  simChannel: 'whatsapp' | 'instagram';
  setSimChannel: (channel: 'whatsapp' | 'instagram') => void;
  onClose: () => void;
};

export function Simulador({ waSim, setWaSim, waLoading, onSimulateWhatsApp, igSim, setIgSim, igLoading, onSimulateInstagram, simChannel, setSimChannel, onClose }: Props) {
  return (
    <div className="space-y-2 border-b border-zinc-800 bg-zinc-950/90 p-3">
      <div className="flex items-center justify-between text-xs font-semibold">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setSimChannel('whatsapp')}
            className={`min-h-11 rounded-md px-3 py-0.5 ${
              simChannel === 'whatsapp' ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400'
            }`}
          >
            WhatsApp
          </button>
          <button
            type="button"
            onClick={() => setSimChannel('instagram')}
            className={`min-h-11 rounded-md px-3 py-0.5 ${
              simChannel === 'instagram' ? 'bg-pink-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400'
            }`}
          >
            Instagram DM
          </button>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar simulador" className="inline-flex h-11 w-11 items-center justify-center text-zinc-500 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {simChannel === 'whatsapp' ? (
        <form onSubmit={onSimulateWhatsApp} className="space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={waSim.phone}
              onChange={(e) => setWaSim({ ...waSim, phone: e.target.value })}
              placeholder="Teléfono (+569...)"
              className="min-h-11 min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
            />
            <input
              type="text"
              value={waSim.name}
              onChange={(e) => setWaSim({ ...waSim, name: e.target.value })}
              placeholder="Nombre"
              className="min-h-11 min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
            />
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={waSim.message}
              onChange={(e) => setWaSim({ ...waSim, message: e.target.value })}
              placeholder="Mensaje de WhatsApp..."
              className="flex-1 min-h-11 min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
            />
            <button
              type="submit"
              disabled={waLoading}
              className="min-h-11 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {waLoading ? '...' : 'Enviar'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={onSimulateInstagram} className="space-y-2">
          <input
            type="text"
            value={igSim.username}
            onChange={(e) => setIgSim({ ...igSim, username: e.target.value })}
            placeholder="Usuario (@cliente_ig)"
            className="w-full min-h-11 min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
          />
          <div className="flex gap-1.5">
            <input
              type="text"
              value={igSim.message}
              onChange={(e) => setIgSim({ ...igSim, message: e.target.value })}
              placeholder="DM de Instagram..."
              className="flex-1 min-h-11 min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
            />
            <button
              type="submit"
              disabled={igLoading}
              className="min-h-11 rounded-lg bg-pink-500 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-pink-400 disabled:opacity-50"
            >
              {igLoading ? '...' : 'Enviar'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
