import { useState } from 'react';
import { apiFetch } from '../../api';
import type { AutomationWorkflow } from '../../types';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';

export function useAutomatizaciones(datos: Datos, avisos: Avisos) {
  const { refreshAutomations } = datos;
  const { runAction } = avisos;
  const [autoTesting, setAutoTesting] = useState(false);

  const handleToggleWorkflow = async (wf: AutomationWorkflow) => {
    await runAction(async () => {
      await apiFetch(
        `/api/admin/automations/${wf.id}`,
        { method: 'PATCH', body: JSON.stringify({ is_active: !wf.is_active }) },
        true
      );
      await refreshAutomations();
    });
  };

  const handleToggleNode = async (wf: AutomationWorkflow, nodeId: string) => {
    const updatedNodes = wf.nodes.map((n) => (n.id === nodeId ? { ...n, enabled: !n.enabled } : n));
    await runAction(async () => {
      await apiFetch(
        `/api/admin/automations/${wf.id}`,
        { method: 'PATCH', body: JSON.stringify({ nodes: updatedNodes }) },
        true
      );
      await refreshAutomations();
    });
  };

  const handleUpdateNodeConfig = async (wf: AutomationWorkflow, nodeId: string, key: string, value: string) => {
    const updatedNodes = wf.nodes.map((n) =>
      n.id === nodeId ? { ...n, config: { ...n.config, [key]: value } } : n
    );
    await runAction(async () => {
      await apiFetch(
        `/api/admin/automations/${wf.id}`,
        { method: 'PATCH', body: JSON.stringify({ nodes: updatedNodes }) },
        true
      );
      await refreshAutomations();
    });
  };

  const handleTestAutomation = async (workflowId?: number) => {
    setAutoTesting(true);
    try {
      await runAction(async () => {
        const qs = workflowId ? `?workflow_id=${workflowId}` : '';
        const data = await apiFetch<{ executed: { workflow: string; summary: string }[] }>(
          `/api/admin/automations/test${qs}`, { method: 'POST' }, true);
        const lines = data.executed.map((r) => `${r.workflow}: ${r.summary}`);
        alert(`Prueba: no se creó ni se envió nada.\n\n${lines.join('\n\n') || 'No hay flujos activos para probar.'}`);
      });
    } finally {
      setAutoTesting(false);
    }
  };

  const handleCreateWorkflow = async (payload: { name: string; description: string; trigger_type: string; nodes?: AutomationWorkflow['nodes'] }) => {
    await runAction(async () => {
      await apiFetch(
        '/api/admin/automations',
        { method: 'POST', body: JSON.stringify({ nodes: [], ...payload, is_active: false }) },
        true
      );
      await refreshAutomations();
    }, 'Automatización creada');
  };

  const handleDeleteWorkflow = async (wfId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/automations/${wfId}`, { method: 'DELETE' }, true);
      await refreshAutomations();
    }, 'Automatización eliminada');
  };

  const handleUpdateWorkflowNodes = async (wf: AutomationWorkflow, nodes: AutomationWorkflow['nodes']) => {
    await runAction(async () => {
      await apiFetch(
        `/api/admin/automations/${wf.id}`,
        { method: 'PATCH', body: JSON.stringify({ nodes }) },
        true
      );
      await refreshAutomations();
    }, 'Flujo actualizado');
  };

  return {
    autoTesting, handleToggleWorkflow, handleToggleNode, handleUpdateNodeConfig, handleTestAutomation, handleCreateWorkflow,
    handleDeleteWorkflow, handleUpdateWorkflowNodes,
  };
}

export type Automatizaciones = ReturnType<typeof useAutomatizaciones>;
