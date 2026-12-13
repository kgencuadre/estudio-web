import type { AutomationRun } from '../../../types';

export function Ejecuciones({ automationRuns }: { automationRuns: AutomationRun[] }) {
  return (
    <details className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <summary className="cursor-pointer text-sm font-bold text-white">Últimas Ejecuciones Automáticas</summary>
      <div className="mt-3">
      {automationRuns.length === 0 ? (
        <p className="text-xs text-zinc-500">
          Aún no se ha ejecutado ningún flujo. Usa "Probar Flujo" o cierra una venta con el chatbot.
        </p>
      ) : (
        <div className="space-y-2">
          {automationRuns.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-950 px-3.5 py-2.5 text-xs"
            >
              <div>
                <span
                  className={`font-semibold ${
                    r.status === 'ok'
                      ? 'text-emerald-400'
                      : r.status === 'skipped'
                      ? 'text-sky-400'
                      : 'text-amber-400'
                  }`}
                >
                  {r.status === 'ok' ? '✓' : r.status === 'skipped' ? '⊘' : '•'} {r.workflow_name}
                </span>
                <p className="mt-0.5 text-zinc-300">{r.summary}</p>
              </div>
              <span className="text-zinc-500">{new Date(r.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
      </div>
    </details>
  );
}
