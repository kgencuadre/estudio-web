import { Save, Undo2 } from 'lucide-react';

/** Aviso fijo mientras haya algo escrito que la web todavía no muestra. */
export function BarraCambios({ onGuardar, onDescartar }: { onGuardar: () => void; onDescartar: () => void }) {
  return (
    <div role="status" className="sticky top-14 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-400/50 bg-zinc-900 p-3 shadow-lg lg:top-20">
      <p className="mr-auto text-sm font-medium text-amber-300">Tienes cambios sin guardar</p>
      <button type="button" onClick={onDescartar} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 px-3 text-sm text-zinc-200">
        <Undo2 className="h-4 w-4" aria-hidden="true" />Descartar
      </button>
      <button type="button" onClick={onGuardar} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950">
        <Save className="h-4 w-4" aria-hidden="true" />Guardar cambios
      </button>
    </div>
  );
}
