import { useState } from 'react';
import { X } from 'lucide-react';
import { destino, type Destino, useBusqueda } from './buscar';
import { Hallazgos } from './Hallazgos';

type Props = { conversationId: number; onPick: (target: Destino) => void; onClose: () => void };

export function BuscarEnChat({ conversationId, onPick, onClose }: Props) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState(false); // al saltar se recoge la lista para ver el hilo
  const search = useBusqueda(text, conversationId);
  return (
    <div className="shrink-0 border-b border-zinc-800 bg-zinc-900">
      <div className="flex gap-1.5 p-2">
        <input
          autoFocus
          type="search"
          value={text}
          onChange={(e) => { setText(e.target.value); setPicked(false); }}
          onFocus={() => setPicked(false)}
          placeholder="Buscar en este chat…"
          aria-label="Buscar en este chat"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
        />
        <button type="button" onClick={onClose} aria-label="Cerrar la búsqueda" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800">
          <X className="h-5 w-5" />
        </button>
      </div>
      {!picked && (
        <div className="max-h-64 overflow-y-auto">
          <Hallazgos {...search} onPick={(found) => { setPicked(true); onPick(destino(found)); }} />
        </div>
      )}
    </div>
  );
}
