import { fraseDelFlujo } from './frases';
import { nodosDePlantilla, PLANTILLAS } from './plantillas';
import type { AutomationsTabProps } from './catalogo';

export function Plantillas({ onUse }: { onUse: AutomationsTabProps['onCreateWorkflow'] }) {
  return (
    <section aria-label="Plantillas listas" className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5">
      <h3 className="text-sm font-bold text-white">Empieza con una plantilla</h3>
      <p className="mt-1 text-xs text-zinc-400">Se guarda pausada: pruébala y actívala cuando quieras.</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {PLANTILLAS.map((plantilla) => {
          const nodes = nodosDePlantilla(plantilla);
          return (
            <li key={plantilla.name} className="flex flex-col gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <p className="text-sm font-semibold text-white">{plantilla.name}</p>
              <p className="flex-1 text-xs leading-5 text-zinc-400">{fraseDelFlujo(plantilla.trigger_type, nodes)}</p>
              <button
                type="button"
                aria-label={`Usar plantilla: ${plantilla.name}`}
                onClick={() => onUse({ name: plantilla.name, description: '', trigger_type: plantilla.trigger_type, nodes })}
                className="min-h-11 rounded-lg border border-amber-400/50 px-3 text-sm font-semibold text-amber-300 hover:bg-amber-400/10"
              >
                Usar plantilla
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
