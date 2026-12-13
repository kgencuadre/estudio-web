import { useState } from 'react';
import { ChevronDown, Plus, Workflow } from 'lucide-react';
import type { AutomationWorkflow } from '../../types';
import { TRIGGER_OPTIONS, type AutomationsTabProps } from './automatizaciones/catalogo';
import { Ejecuciones } from './automatizaciones/Ejecuciones';
import { NuevoFlujo } from './automatizaciones/NuevoFlujo';
import { Plantillas } from './automatizaciones/ListaPlantillas';
import { TarjetaFlujo } from './automatizaciones/TarjetaFlujo';

export function AutomationsTab({
  workflows,
  automationRuns,
  colorOptions,
  messageTemplates,
  autoTesting,
  onToggleWorkflow,
  onTestAutomation,
  onToggleNode,
  onUpdateNodeConfig,
  onCreateWorkflow,
  onDeleteWorkflow,
  onUpdateWorkflowNodes,
}: AutomationsTabProps) {
  const [showNewForm, setShowNewForm] = useState(false);
  const [openTrigger, setOpenTrigger] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTrigger, setNewTrigger] = useState('sale_closed');
  const workflowFolders = Array.from(workflows.reduce((groups, workflow) => {
    const group = groups.get(workflow.trigger_type) || [];
    group.push(workflow);
    groups.set(workflow.trigger_type, group);
    return groups;
  }, new Map<string, AutomationWorkflow[]>()));

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await onCreateWorkflow({ name: newName.trim(), description: newDesc.trim(), trigger_type: newTrigger });
    setNewName('');
    setNewDesc('');
    setNewTrigger('sale_closed');
    setShowNewForm(false);
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 sm:space-y-6">
      {/* Header & Create Workflow Button */}
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:flex-row sm:items-center sm:p-5">
        <div>
          <h2 className="text-base font-bold text-white">Automatizaciones</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
            Elige cuándo empieza un flujo y qué pasos ejecutar. Puedes probarlo antes de dejarlo activo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:w-auto"
        >
          <Plus className="h-3.5 w-3.5" /> Nueva Automatización
        </button>
      </div>

      {showNewForm && <Plantillas onUse={async (payload) => { await onCreateWorkflow(payload); setOpenTrigger(payload.trigger_type); setShowNewForm(false); }} />}

      {showNewForm && (
        <NuevoFlujo
          setShowNewForm={setShowNewForm} newName={newName} setNewName={setNewName} newDesc={newDesc} setNewDesc={setNewDesc}
          newTrigger={newTrigger} setNewTrigger={setNewTrigger} onSubmit={handleCreateSubmit}
        />
      )}

      {workflows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/50 px-5 py-10 text-center">
          <Workflow aria-hidden="true" className="mx-auto h-8 w-8 text-zinc-500" />
          <p className="mt-3 text-sm font-semibold text-white">Todavía no hay flujos</p>
          <p className="mt-1 text-xs text-zinc-400">Crea una automatización para conectar un evento con acciones del CRM, agenda o chat.</p>
        </div>
      )}

      <section aria-label="Automatizaciones agrupadas por disparador" className="space-y-3">
      {workflowFolders.map(([triggerType, folderWorkflows]) => {
        const folderName = TRIGGER_OPTIONS.find((trigger) => trigger.value === triggerType)?.label || triggerType;
        return <details key={triggerType} open={openTrigger === triggerType || undefined} className="group overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/55">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-zinc-200 marker:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 sm:px-5">
          <span className="flex min-w-0 items-center gap-2"><Workflow className="h-4 w-4 shrink-0 text-amber-400" /><span className="truncate">{folderName}</span><span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">{folderWorkflows.length}</span></span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-500 transition group-open:rotate-180" />
        </summary>
        <div className="space-y-4 border-t border-zinc-800 p-3 sm:space-y-5 sm:p-4">
      {folderWorkflows.map((wf) => (
        <TarjetaFlujo
          key={wf.id} wf={wf} colorOptions={colorOptions} messageTemplates={messageTemplates} autoTesting={autoTesting}
          onToggleWorkflow={onToggleWorkflow} onTestAutomation={onTestAutomation} onToggleNode={onToggleNode}
          onUpdateNodeConfig={onUpdateNodeConfig} onDeleteWorkflow={onDeleteWorkflow} onUpdateWorkflowNodes={onUpdateWorkflowNodes}
        />
      ))}
        </div>
      </details>;
      })}
      </section>

      <Ejecuciones automationRuns={automationRuns} />
    </div>
  );
}
