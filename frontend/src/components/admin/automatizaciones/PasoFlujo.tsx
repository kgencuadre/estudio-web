import { ArrowDown, Filter, Trash2, Zap } from 'lucide-react';
import type { AutomationNode, AutomationWorkflow } from '../../../types';
import type { AutomationsTabProps } from './catalogo';
import { ConfigNodo } from './ConfigNodo';

type Props = Pick<AutomationsTabProps, 'colorOptions' | 'messageTemplates' | 'onToggleNode' | 'onUpdateNodeConfig'> & {
  wf: AutomationWorkflow;
  node: AutomationNode;
  idx: number;
  onRemove: (wf: AutomationWorkflow, nodeId: string) => Promise<void>;
};

export function PasoFlujo({ wf, node, idx, colorOptions, messageTemplates, onToggleNode, onUpdateNodeConfig, onRemove }: Props) {
  return (
    <li className="flex flex-col items-stretch">
      <div
        className={`w-full rounded-xl border p-3.5 transition sm:p-4 ${
          node.type === 'trigger'
            ? 'border-amber-400/60 bg-amber-400/10'
            : node.type === 'condition'
            ? node.enabled
              ? 'border-sky-500/50 bg-sky-950/30'
              : 'border-zinc-800 bg-zinc-900/40 opacity-55'
            : node.enabled
            ? 'border-emerald-500/40 bg-zinc-900'
            : 'border-zinc-800 bg-zinc-900/40 opacity-55'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-zinc-400">
            {node.type === 'condition' ? (
              <Filter className="h-3 w-3 text-sky-400" />
            ) : (
              <Zap className={`h-3 w-3 ${node.type === 'trigger' ? 'text-amber-400' : 'text-emerald-400'}`} />
            )}
            {node.type === 'trigger'
              ? 'Disparador'
              : node.type === 'condition'
              ? 'Condición'
              : `Acción ${idx}`}
          </span>
          {node.type !== 'trigger' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleNode(wf, node.id)}
                aria-label={`${node.enabled ? 'Desactivar' : 'Activar'} ${node.label}`}
                className={`min-h-11 min-w-11 rounded-full px-3 py-1 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  node.enabled ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {node.enabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => onRemove(wf, node.id)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-800 hover:text-rose-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-400"
                aria-label={`Quitar ${node.label}`}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
        <p className="mt-2 text-sm font-semibold text-white">{node.label}</p>

        <ConfigNodo wf={wf} node={node} colorOptions={colorOptions} messageTemplates={messageTemplates} onUpdateNodeConfig={onUpdateNodeConfig} />
      </div>

      {idx < wf.nodes.length - 1 && <ArrowDown aria-hidden="true" className="mx-auto my-1 h-4 w-4 text-zinc-600" />}
    </li>
  );
}
