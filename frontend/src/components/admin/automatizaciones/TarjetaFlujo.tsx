import { Filter, Play, Trash2, Workflow } from 'lucide-react';
import type { AutomationNode, AutomationWorkflow } from '../../../types';
import { ACTION_CATALOG, type AutomationsTabProps } from './catalogo';
import { PasoFlujo } from './PasoFlujo';
import { fraseDelFlujo } from './frases';

type Props = Pick<
  AutomationsTabProps,
  'colorOptions' | 'messageTemplates' | 'autoTesting' | 'onToggleWorkflow' | 'onTestAutomation' | 'onToggleNode' | 'onUpdateNodeConfig' | 'onDeleteWorkflow' | 'onUpdateWorkflowNodes'
> & { wf: AutomationWorkflow };

export function TarjetaFlujo({
  wf, colorOptions, messageTemplates, autoTesting, onToggleWorkflow, onTestAutomation, onToggleNode,
  onUpdateNodeConfig, onDeleteWorkflow, onUpdateWorkflowNodes,
}: Props) {
  const handleAddCondition = async (wf: AutomationWorkflow) => {
    const node: AutomationNode = {
      id: `cond_${Date.now()}`,
      type: 'condition',
      action: 'filter',
      label: 'Condición (Filtro)',
      enabled: true,
      config: { field: 'package_name', operator: 'contains', value: '' },
    };
    await onUpdateWorkflowNodes(wf, [...wf.nodes, node]);
  };

  const handleAddAction = async (wf: AutomationWorkflow, actionKey: string) => {
    const preset = ACTION_CATALOG.find((a) => a.action === actionKey);
    if (!preset) return;
    const node: AutomationNode = {
      id: `act_${Date.now()}`,
      type: 'action',
      action: preset.action,
      label: preset.label,
      enabled: true,
      config: { ...preset.defaultConfig },
    };
    await onUpdateWorkflowNodes(wf, [...wf.nodes, node]);
  };

  const handleRemoveNode = async (wf: AutomationWorkflow, nodeId: string) => {
    await onUpdateWorkflowNodes(
      wf,
      wf.nodes.filter((n) => n.id !== nodeId)
    );
  };

  return (
    <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4 sm:space-y-5 sm:p-5">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <Workflow className="h-5 w-5 text-amber-400" />
            <h2 className="break-words text-base font-bold text-white sm:text-lg">{wf.name}</h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                wf.is_active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {wf.is_active ? 'Activo' : 'Pausado'}
            </span>
          </div>
          <p data-frase className="mt-2 text-sm leading-6 text-zinc-200">{fraseDelFlujo(wf.trigger_type, wf.nodes)}</p>
          {wf.description && <p className="mt-1 text-xs text-zinc-400">{wf.description}</p>}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => onToggleWorkflow(wf)}
            className="min-h-11 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-400"
          >
            {wf.is_active ? 'Pausar Flujo' : 'Activar Flujo'}
          </button>
          <button
            type="button"
            onClick={() => onTestAutomation(wf.id)}
            disabled={autoTesting}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" /> {autoTesting ? 'Ejecutando...' : 'Probar sin enviar nada'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirm(`¿Eliminar la automatización "${wf.name}"?`)) {
                onDeleteWorkflow(wf.id);
              }
            }}
            className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-500/30 px-3 py-2 text-xs text-rose-300 transition hover:bg-rose-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400 sm:col-span-1"
            title="Eliminar automatización"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Eliminar
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3 sm:p-5">
        <ol className="mx-auto flex max-w-3xl flex-col items-stretch gap-2">
          {wf.nodes.map((node, idx) => (
            <PasoFlujo
              key={node.id} wf={wf} node={node} idx={idx} colorOptions={colorOptions} messageTemplates={messageTemplates}
              onToggleNode={onToggleNode} onUpdateNodeConfig={onUpdateNodeConfig} onRemove={handleRemoveNode}
            />
          ))}
        </ol>
      </div>

      {/* Add Condition / Action Toolbar */}
      <div className="flex flex-col gap-2 border-t border-zinc-800 pt-4 sm:flex-row sm:flex-wrap sm:items-center">
        <span className="text-xs font-medium text-zinc-300">Añadir un paso</span>
        <button
          type="button"
          onClick={() => handleAddCondition(wf)}
          className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-200 transition hover:bg-sky-500/20"
        >
          <Filter className="h-3 w-3" /> + Condición
        </button>
        <select
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) {
              handleAddAction(wf, e.target.value);
              e.target.value = '';
            }
          }}
          aria-label="Añadir una acción al flujo"
          className="min-h-11 w-full rounded-lg border border-emerald-500/40 bg-zinc-950 px-3 py-2 text-xs font-medium text-emerald-200 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 sm:w-auto"
        >
          <option value="" disabled>
            + Agregar Acción...
          </option>
          {ACTION_CATALOG.map((a) => (
            <option key={a.action} value={a.action} className="bg-zinc-950 text-white">
              {a.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
