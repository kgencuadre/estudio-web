import type { AutomationRun } from '../../../types';

const ESTADOS: Record<string, { label: string; color: string }> = {
  ok: { label: 'Hecho', color: 'text-emerald-300' },
  skipped: { label: 'No se ejecutó', color: 'text-sky-300' },
  error: { label: 'Falló', color: 'text-rose-300' },
};

export function Ejecuciones({ automationRuns }: { automationRuns: AutomationRun[] }) {
  return (
    <details className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-white">Últimas Ejecuciones Automáticas</summary>
      <div className="mt-3">
      {automationRuns.length === 0 ? (
        <p className="text-xs text-zinc-400">
          Aún no se ha ejecutado ningún flujo. Usa "Probar sin enviar nada" o cierra una venta con el chatbot.
        </p>
      ) : (
        <div className="space-y-2">
          {automationRuns.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-950 px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-white">{r.workflow_name}</p>
                <span className={`font-semibold ${ESTADOS[r.status]?.color ?? 'text-amber-300'}`}>{ESTADOS[r.status]?.label ?? r.status}</span>
                <p className="mt-0.5 break-words text-zinc-300">{r.summary}</p>
              </div>
              <span className="text-zinc-400">{new Date(r.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
      </div>
    </details>
  );
}
