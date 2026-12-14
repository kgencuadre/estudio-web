import type { Envio } from './useEnvios';

interface Props { pending: Envio[]; onRetry: (envio: Envio) => void; onDiscard: (clientId: string) => void }

const BUTTON = 'min-h-11 min-w-11 rounded-full border border-zinc-700 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-800';

export function PorEnviar({ pending, onRetry, onDiscard }: Props) {
  return (
    <>
      {pending.map((envio) => (
        <div key={envio.clientId} className="flex flex-col items-end gap-1">
          <div className={`max-w-[82%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm border px-3.5 py-2 text-xs sm:text-sm ${envio.error ? 'border-red-500/60 bg-red-950/60 text-red-100' : 'border-zinc-700 bg-zinc-900 text-zinc-300'}`}>
            {envio.file && <p className="break-all font-semibold">📎 {envio.file.name}</p>}
            {envio.text}
          </div>
          {envio.error ? (
            <div role="alert" className="flex flex-wrap items-center justify-end gap-2 text-xs text-red-400">
              <span><strong>No se envió.</strong> {envio.error}</span>
              <button type="button" onClick={() => onRetry(envio)} className={BUTTON}>Reintentar</button>
              <button type="button" onClick={() => onDiscard(envio.clientId)} className={BUTTON}>Descartar</button>
            </div>
          ) : (
            <p className="text-xs text-zinc-400">Enviando…</p>
          )}
        </div>
      ))}
    </>
  );
}
