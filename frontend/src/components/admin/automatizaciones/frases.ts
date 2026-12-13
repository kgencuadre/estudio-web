import { t } from '../../../lib/terms';
import type { AutomationNode } from '../../../types';

// Cada flujo contado como una frase: «Cuando pasa X, hacer Y».
const WHEN: Record<string, string> = {
  sale_closed: 'el asistente cierra una venta',
  booking_requested: 'alguien pide una reserva en la web',
  appointment_created: t('se agenda {un|una:cita} {cita}'),
  appointment_updated: t('cambian los datos de {un|una:cita} {cita}'),
  appointment_status_changed: t('cambia el estado de {un|una:cita} {cita}'),
  chat_starred: 'marcas un chat con estrella',
  chat_labeled: 'se etiqueta un chat',
  incoming_message: 'llega un mensaje nuevo',
};

const THEN: Record<string, string> = {
  create_client: t('guardar {el|la:cliente} {cliente}'),
  create_appointment: t('agendar {el|la:cita} {cita}'),
  create_gallery: 'crear su galería con PIN',
  send_whatsapp: 'enviarle un WhatsApp',
  send_instagram: 'enviarle un mensaje de Instagram',
  send_email: 'enviarle un correo',
  add_chat_label: 'etiquetar el chat',
  export_chat_md: 'guardar el chat para entrenar la IA',
  add_client_note: t('anotar un seguimiento en {el|la:cliente} {cliente}'),
  pause_ai: 'pausar la IA para responder tú',
  archive_chat: 'archivar el chat',
  send_admin_push: 'avisarte en el celular',
};

export function fraseDelFlujo(triggerType: string, nodes: AutomationNode[]): string {
  const when = WHEN[triggerType] ?? triggerType;
  const steps = nodes.filter((node) => node.type === 'action' && node.enabled).map((node) => THEN[node.action] ?? node.label);
  const condition = nodes.some((node) => node.type === 'condition' && node.enabled) ? ' y se cumple la condición' : '';
  const then = steps.length > 1 ? `${steps.slice(0, -1).join(', ')} y ${steps[steps.length - 1]}` : steps[0] ?? 'no se hace nada todavía';
  return `Cuando ${when}${condition}, ${then}.`;
}
