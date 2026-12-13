import type { Subida } from './useSubida';

const BOTON = 'min-h-11 rounded-xl px-4 text-sm font-semibold';
const fotos = (n: number) => `${n} ${n === 1 ? 'foto subida' : 'fotos subidas'}`;

export function AvanceSubida({ subida, onRetry, onClose }: { subida: Subida; onRetry: () => void; onClose: () => void }) {
  return (
    <div role="status" className="space-y-2 border-t border-zinc-800/80 bg-zinc-950/70 px-4 py-2.5 text-xs">
      {subida.error ? (
        <>
          <p className="text-red-300">{subida.error}. Van {subida.done} de {subida.total}.</p>
          <div className="flex gap-2">
            <button type="button" onClick={onRetry} className={`${BOTON} bg-amber-400 text-zinc-950`}>Reintentar</button>
            <button type="button" onClick={onClose} className={`${BOTON} bg-zinc-800 text-zinc-200`}>Cancelar</button>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-zinc-200">
              {subida.finished
                ? `Listo: ${fotos(subida.total)}`
                : subida.waiting
                  ? `Sin conexión, reintentando… (${subida.done} de ${subida.total})`
                  : `Subiendo ${subida.done} de ${subida.total} fotos…`}
            </span>
            <span className="font-bold text-amber-400">{subida.percent}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <div className="h-full rounded-full bg-amber-400 transition-all duration-300" style={{ width: `${subida.percent}%` }} />
          </div>
        </>
      )}
      {subida.finished && subida.rejected && (
        <div className="flex items-center justify-between gap-2 text-red-300">
          <span>No todo entró: {subida.rejected}</span>
          <button type="button" onClick={onClose} className={`${BOTON} bg-zinc-800 text-zinc-200`}>Cerrar</button>
        </div>
      )}
    </div>
  );
}
