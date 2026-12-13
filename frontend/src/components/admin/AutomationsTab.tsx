import { useState } from 'react';
import { ArrowDown, ChevronDown, Filter, Play, Plus, Trash2, Workflow, Zap } from 'lucide-react';
import type { AutomationNode, AutomationRun, AutomationWorkflow } from '../../types';

interface AutomationsTabProps {
  workflows: AutomationWorkflow[];
  automationRuns: AutomationRun[];
  colorOptions: { name: string; hex: string }[];
  messageTemplates: Record<string, { label: string; subject: string; body: string }>;
  autoTesting: boolean;
  onToggleWorkflow: (wf: AutomationWorkflow) => Promise<void>;
  onTestAutomation: (workflowId?: number) => Promise<void>;
  onToggleNode: (wf: AutomationWorkflow, nodeId: string) => Promise<void>;
  onUpdateNodeConfig: (wf: AutomationWorkflow, nodeId: string, key: string, value: string) => Promise<void>;
  onCreateWorkflow: (payload: { name: string; description: string; trigger_type: string }) => Promise<void>;
  onDeleteWorkflow: (wfId: number) => Promise<void>;
  onUpdateWorkflowNodes: (wf: AutomationWorkflow, nodes: AutomationNode[]) => Promise<void>;
}

const TRIGGER_OPTIONS = [
  { value: 'sale_closed', label: 'Bot cierra una venta (Web / WhatsApp)' },
  { value: 'booking_requested', label: 'Cliente envía solicitud de reserva web' },
  { value: 'appointment_created', label: 'Se agenda una nueva cita' },
  { value: 'appointment_updated', label: 'Se actualizan los datos de una cita' },
  { value: 'appointment_status_changed', label: 'Cambia el estado de una cita' },
  { value: 'chat_starred', label: 'Se marca un chat con estrella ★' },
  { value: 'chat_labeled', label: 'Se asigna una etiqueta al chat' },
  { value: 'incoming_message', label: 'Llega un mensaje nuevo' },
];

const ACTION_CATALOG: { action: string; label: string; defaultConfig: Record<string, string> }[] = [
  { action: 'create_client', label: 'Crear / Actualizar Cliente (CRM)', defaultConfig: { color_tag: '#10b981', tag_label: 'Venta Bot' } },
  { action: 'create_appointment', label: 'Agendar Cita en Agenda', defaultConfig: { status: 'confirmada' } },
  { action: 'create_gallery', label: 'Crear galería protegida por PIN', defaultConfig: { expires_days: '30' } },
  {
    action: 'send_whatsapp',
    label: 'Enviar WhatsApp Automático',
    defaultConfig: { message: 'Hola {name}, confirmamos tu sesión ({package_name}) para el {date} a las {time}.' },
  },
  {
    action: 'send_instagram',
    label: 'Enviar Instagram DM Automático',
    defaultConfig: { message: 'Hola {name}, confirmamos tu sesión ({package_name}) para el {date} a las {time}.' },
  },
  {
    action: 'send_email',
    label: 'Enviar Correo Automático (Gmail)',
    defaultConfig: { template_id: 'appointment_confirmation' },
  },
  { action: 'add_chat_label', label: 'Asignar Etiqueta al Chat', defaultConfig: { label: 'Cerrado' } },
  { action: 'export_chat_md', label: 'Exportar Chat a Entrenamiento IA (.md)', defaultConfig: {} },
  { action: 'add_client_note', label: 'Agregar Nota de Seguimiento al Cliente', defaultConfig: { note: 'Recordar envío de galería ({package_name})' } },
  { action: 'pause_ai', label: 'Pausar IA (Traspaso Humano)', defaultConfig: {} },
  { action: 'archive_chat', label: 'Archivar Chat Automáticamente', defaultConfig: {} },
  { action: 'send_admin_push', label: 'Enviar push a administración', defaultConfig: { message: 'Se ejecutó {workflow}' } },
];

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

      {showNewForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="grid gap-4 rounded-2xl border border-amber-400/40 bg-zinc-900/90 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3"
        >
          <p className="text-xs leading-5 text-zinc-400 sm:col-span-2 lg:col-span-3">
            El nuevo flujo se guardará pausado. Añade al menos una acción, pruébalo y luego actívalo.
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Nombre del flujo *</label>
            <input
              type="text"
              required
              placeholder="Ej: Confirmar Book Profesional por WhatsApp"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Cuándo se inicia</label>
            <select
              value={newTrigger}
              onChange={(e) => setNewTrigger(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
            >
              {TRIGGER_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Descripción (opcional)</label>
            <input
              type="text"
              placeholder="Qué hace este flujo..."
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
            />
          </div>
          <div className="flex flex-col-reverse justify-end gap-2 sm:col-span-2 sm:flex-row lg:col-span-3">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="min-h-11 rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
            >
              Crear pausado
            </button>
          </div>
        </form>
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
        return <details key={triggerType} className="group overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/55">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-zinc-200 marker:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 sm:px-5">
          <span className="flex min-w-0 items-center gap-2"><Workflow className="h-4 w-4 shrink-0 text-amber-400" /><span className="truncate">{folderName}</span><span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">{folderWorkflows.length}</span></span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-500 transition group-open:rotate-180" />
        </summary>
        <div className="space-y-4 border-t border-zinc-800 p-3 sm:space-y-5 sm:p-4">
      {folderWorkflows.map((wf) => (
        <div key={wf.id} className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4 sm:space-y-5 sm:p-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <Workflow className="h-5 w-5 text-amber-400" />
                <h2 className="break-words text-base font-bold text-white sm:text-lg">{wf.name}</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    wf.is_active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {wf.is_active ? 'Activo' : 'Pausado'}
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-400">{wf.description || `Disparador: ${wf.trigger_type}`}</p>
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
                <Play className="h-3.5 w-3.5" /> {autoTesting ? 'Ejecutando...' : 'Probar Flujo'}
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
                <li key={node.id} className="flex flex-col items-stretch">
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
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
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
                            className={`min-h-11 rounded-full px-3 py-1 text-[10px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                              node.enabled ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                            }`}
                          >
                            {node.enabled ? 'ON' : 'OFF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveNode(wf, node.id)}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-800 hover:text-rose-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-400"
                            aria-label={`Quitar ${node.label}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                    <p className="mt-2 text-sm font-semibold text-white">{node.label}</p>

                    {node.type === 'condition' && (
                      <div className="mt-3 space-y-2 border-t border-zinc-800 pt-2.5 text-xs">
                        <select
                          value={node.config.field || 'package_name'}
                          onChange={async (e) => {
                            const field = e.target.value;
                            await onUpdateNodeConfig(wf, node.id, 'field', field);
                            if (field !== 'amount' && ['gte', 'lte'].includes(node.config.operator || '')) {
                              await onUpdateNodeConfig(wf, node.id, 'operator', 'contains');
                            }
                          }}
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                        >
                          <option value="package_name">Paquete</option>
                          <option value="amount">Monto ($ CLP)</option>
                          <option value="channel">Canal (web / whatsapp)</option>
                          <option value="chat_label">Etiqueta del chat</option>
                          <option value="phone">Teléfono</option>
                          <option value="date">Fecha de sesión</option>
                          <option value="time">Hora de sesión</option>
                          <option value="status">Estado de cita</option>
                          <option value="name">Nombre</option>
                          <option value="email">Correo electrónico</option>
                          <option value="notes">Mensaje / notas</option>
                        </select>
                        <select
                          value={node.config.operator || 'contains'}
                          onChange={(e) => onUpdateNodeConfig(wf, node.id, 'operator', e.target.value)}
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                        >
                          <option value="contains">Contiene</option>
                          <option value="equals">Es igual a</option>
                          <option value="not_equals">Es distinto de</option>
                          {node.config.field === 'amount' && <option value="gte">Mayor o igual que (&gt;=)</option>}
                          {node.config.field === 'amount' && <option value="lte">Menor o igual que (&lt;=)</option>}
                          <option value="not_empty">No está vacío</option>
                        </select>
                        <input
                          type="text"
                          placeholder={node.config.operator === 'not_empty' ? 'No requiere valor' : 'Valor a comparar (ej: 50000 o Book)'}
                          defaultValue={node.config.value || ''}
                          disabled={node.config.operator === 'not_empty'}
                          onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'value', e.target.value)}
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                        />
                      </div>
                    )}

                    {node.action === 'create_client' && (
                      <div className="mt-3 space-y-2 border-t border-zinc-800 pt-2.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-zinc-400">Etiqueta:</span>
                          <input
                            type="text"
                            defaultValue={node.config.tag_label || 'Venta Bot'}
                            onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'tag_label', e.target.value)}
                            className="min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-2 text-sm text-white"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-zinc-400">Color:</span>
                          {colorOptions.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => onUpdateNodeConfig(wf, node.id, 'color_tag', c.hex)}
                            aria-label={`Usar color ${c.name}`}
                            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border transition ${
                              node.config.color_tag === c.hex ? 'border-white' : 'border-transparent'
                            }`}
                          >
                            <span className="h-4 w-4 rounded-full" style={{ backgroundColor: c.hex }} />
                          </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {node.action === 'create_appointment' && (
                      <div className="mt-3 space-y-2 border-t border-zinc-800 pt-2.5 text-xs">
                        <p className="leading-5 text-zinc-400">Solo agenda si el disparador incluye fecha y hora confirmadas. Si falta una, el paso se omite.</p>
                        <div className="flex items-center gap-2">
                          <span className="text-zinc-400">Estado:</span>
                          <select
                            defaultValue={node.config.status || 'confirmada'}
                            onChange={(e) => onUpdateNodeConfig(wf, node.id, 'status', e.target.value)}
                            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                          >
                            <option value="confirmada">Confirmada</option>
                            <option value="pendiente">Pendiente</option>
                            <option value="completada">Completada</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {node.action === 'add_chat_label' && (
                      <div className="mt-3 space-y-2 border-t border-zinc-800 pt-2.5 text-xs">
                        <span className="text-zinc-400">Etiqueta a asignar:</span>
                        <input
                          type="text"
                          defaultValue={node.config.label || 'Cerrado'}
                          onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'label', e.target.value)}
                          className="min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-2 text-sm text-white"
                        />
                      </div>
                    )}

                    {node.action === 'add_client_note' && (
                      <div className="mt-3 space-y-2 border-t border-zinc-800 pt-2.5 text-xs">
                        <span className="text-zinc-400">Nota automática:</span>
                        <input
                          type="text"
                          defaultValue={node.config.note || 'Seguimiento ({package_name})'}
                          onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'note', e.target.value)}
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                        />
                      </div>
                    )}

                    {node.action === 'create_gallery' && (
                      <div className="mt-3 space-y-2 border-t border-zinc-800 pt-2.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-zinc-400">Expira (días):</span>
                          <input
                            type="number"
                            min={1}
                            placeholder="30"
                            defaultValue={node.config.expires_days || ''}
                            onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'expires_days', e.target.value)}
                            className="w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                          />
                        </div>
                      </div>
                    )}

                    {(node.action === 'send_whatsapp' || node.action === 'send_instagram') && (
                      <div className="mt-3 space-y-1.5 border-t border-zinc-800 pt-2.5 text-xs">
                        <span className="text-[10px] leading-4 text-zinc-400">
                          Variables: {'{name}'}, {'{package_name}'}, {'{date}'}, {'{time}'}, {'{notes}'}. Requiere credenciales de WhatsApp o Meta.
                        </span>
                        <textarea
                          rows={2}
                          defaultValue={node.config.message || ''}
                          onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'message', e.target.value)}
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                        />
                      </div>
                    )}

                    {node.action === 'send_email' && (
                      <div className="mt-3 space-y-1.5 border-t border-zinc-800 pt-2.5 text-xs">
                        <span className="text-[10px] leading-4 text-zinc-400">
                          Variables: {'{name}'}, {'{package_name}'}, {'{date}'}, {'{gallery_url}'}, {'{gallery_pin}'}, {'{policies}'}. Requiere SMTP configurado.
                        </span>
                        <label className="block text-zinc-400">Plantilla editable
                          <select value={node.config.template_id || 'appointment_confirmation'} onChange={(e) => onUpdateNodeConfig(wf, node.id, 'template_id', e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-2 text-xs text-white">
                            {Object.entries(messageTemplates).map(([key, template]) => <option key={key} value={key}>{template.label}</option>)}
                          </select>
                        </label>
                        <p className="text-[10px] text-zinc-500">Si dejas asunto y cuerpo vacíos, se usará el texto de la plantilla elegida. Puedes sobreescribirlo abajo.</p>
                        <input
                          type="text"
                          defaultValue={node.config.subject || ''}
                          onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'subject', e.target.value)}
                          placeholder="Asunto..."
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                        />
                        <textarea
                          rows={2}
                          defaultValue={node.config.body || ''}
                          onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'body', e.target.value)}
                          placeholder="Cuerpo del correo..."
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                        />
                      </div>
                    )}

                    {node.action === 'send_admin_push' && (
                      <div className="mt-3 space-y-1.5 border-t border-zinc-800 pt-2.5 text-xs">
                        <p className="text-[10px] leading-4 text-zinc-400">Este aviso solo se envía a los dispositivos suscritos desde una sesión de administración.</p>
                        <input
                          type="text"
                          defaultValue={node.config.message || 'Se ejecutó {workflow}'}
                          onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'message', e.target.value)}
                          className="min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
                        />
                      </div>
                    )}
                  </div>

                  {idx < wf.nodes.length - 1 && <ArrowDown aria-hidden="true" className="mx-auto my-1 h-4 w-4 text-zinc-600" />}
                </li>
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
      ))}
        </div>
      </details>;
      })}
      </section>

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
    </div>
  );
}
