import type { LucideIcon } from 'lucide-react';

const VISIBLE = 3;

export interface Fila {
  id: number;
  titulo: string;
  detalle: string;
  accion?: { texto: string; etiqueta: string; onClick?: () => void; href?: string };
}

interface BloqueProps {
  titulo: string;
  icon: LucideIcon;
  filas: Fila[];
  vacio: string;
  verTodo: { texto: string; onClick: () => void };
}

const ACTION = 'inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-amber-400 px-3 text-sm font-semibold text-zinc-950 hover:bg-amber-300';

export function Bloque({ titulo, icon: Icon, filas, vacio, verTodo }: BloqueProps) {
  return (
    <section aria-label={titulo} className="flex min-w-0 flex-col rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
      <div className="flex items-center gap-3">
        <Icon className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
        <h3 className="min-w-0 flex-1 font-semibold text-white">{titulo}</h3>
        <span data-cifra className="text-2xl font-bold tabular-nums text-white">{filas.length}</span>
      </div>
      {filas.length === 0 && <p className="mt-3 text-sm text-zinc-400">{vacio}</p>}
      <ul className="mt-3 flex-1 space-y-2">
        {filas.slice(0, VISIBLE).map(({ id, titulo: nombre, detalle, accion }) => (
          <li key={id} className="flex items-center gap-3 rounded-xl bg-zinc-950 px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-zinc-200">{nombre}</span>
              <span className="block truncate text-xs text-zinc-400">{detalle}</span>
            </span>
            {accion?.href && <a className={ACTION} href={accion.href} aria-label={accion.etiqueta}>{accion.texto}</a>}
            {accion?.onClick && <button type="button" className={ACTION} onClick={accion.onClick} aria-label={accion.etiqueta}>{accion.texto}</button>}
          </li>
        ))}
      </ul>
      <button type="button" onClick={verTodo.onClick} className="mt-2 min-h-11 self-start text-sm font-semibold text-amber-300 hover:text-amber-200">{verTodo.texto}</button>
    </section>
  );
}
