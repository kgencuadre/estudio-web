import { t } from '../../../lib/terms';
import { on } from '../../../lib/modules';
import type { AutomationNode, AutomationRun, AutomationWorkflow } from '../../../types';

export interface AutomationsTabProps {
  workflows: AutomationWorkflow[];
  automationRuns: AutomationRun[];
  colorOptions: { name: string; hex: string }[];
  messageTemplates: Record<string, { label: string; subject: string; body: string }>;
  autoTesting: boolean;
  onToggleWorkflow: (wf: AutomationWorkflow) => Promise<void>;
  onTestAutomation: (workflowId?: number) => Promise<void>;
  onToggleNode: (wf: AutomationWorkflow, nodeId: string) => Promise<void>;
  onUpdateNodeConfig: (wf: AutomationWorkflow, nodeId: string, key: string, value: string) => Promise<void>;
  onCreateWorkflow: (payload: { name: string; description: string; trigger_type: string; nodes?: AutomationNode[] }) => Promise<void>;
  onDeleteWorkflow: (wfId: number) => Promise<void>;
  onUpdateWorkflowNodes: (wf: AutomationWorkflow, nodes: AutomationNode[]) => Promise<void>;
}

export const TRIGGER_OPTIONS = [
  { value: 'sale_closed', label: 'Bot cierra una venta (Web / WhatsApp)' },
  { value: 'booking_requested', label: t('{Cliente} envía solicitud de reserva web') },
  { value: 'appointment_created', label: t('Se agenda {un|una:cita} {nuevo|nueva:cita} {cita}') },
  { value: 'appointment_updated', label: t('Se actualizan los datos de {un|una:cita} {cita}') },
  { value: 'appointment_status_changed', label: t('Cambia el estado de {un|una:cita} {cita}') },
  { value: 'chat_starred', label: 'Se marca un chat con estrella ★' },
  { value: 'chat_labeled', label: 'Se asigna una etiqueta al chat' },
  { value: 'incoming_message', label: 'Llega un mensaje nuevo' },
];

export const ACTION_CATALOG: { action: string; label: string; defaultConfig: Record<string, string> }[] = [
  { action: 'create_client', label: t('Crear / Actualizar {Cliente} (CRM)'), defaultConfig: { color_tag: '#10b981', tag_label: 'Venta Bot' } },
  { action: 'create_appointment', label: t('Agendar {Cita} en Agenda'), defaultConfig: { status: 'confirmada' } },
  ...(on('galerias') ? [{ action: 'create_gallery', label: 'Crear galería protegida por PIN', defaultConfig: { expires_days: '30' } }] : []),
  {
    action: 'send_whatsapp',
    label: 'Enviar WhatsApp Automático',
    defaultConfig: { message: t('Hola {name}, confirmamos tu {cita} ({package_name}) para el {date} a las {time}.') },
  },
  {
    action: 'send_instagram',
    label: 'Enviar Instagram DM Automático',
    defaultConfig: { message: t('Hola {name}, confirmamos tu {cita} ({package_name}) para el {date} a las {time}.') },
  },
  {
    action: 'send_email',
    label: 'Enviar Correo Automático (Gmail)',
    defaultConfig: { template_id: 'appointment_confirmation' },
  },
  { action: 'add_chat_label', label: 'Asignar Etiqueta al Chat', defaultConfig: { label: 'Cerrado' } },
  { action: 'export_chat_md', label: 'Exportar Chat a Entrenamiento IA (.md)', defaultConfig: {} },
  { action: 'add_client_note', label: t('Agregar Nota de Seguimiento al {Cliente}'), defaultConfig: { note: 'Recordar envío de galería ({package_name})' } },
  { action: 'pause_ai', label: 'Pausar IA (Traspaso Humano)', defaultConfig: {} },
  { action: 'archive_chat', label: 'Archivar Chat Automáticamente', defaultConfig: {} },
  { action: 'send_admin_push', label: 'Enviar push a administración', defaultConfig: { message: 'Se ejecutó {workflow}' } },
];
