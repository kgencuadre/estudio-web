import { t } from '../../../lib/terms';
import type { AutomationNode } from '../../../types';
import { ACTION_CATALOG } from './catalogo';

export interface Plantilla {
  name: string;
  trigger_type: string;
  actions: string[];
}

export const PLANTILLAS: Plantilla[] = [
  { name: 'Recordar entregar las fotos', trigger_type: 'sale_closed', actions: ['create_client', 'add_client_note'] },
  { name: 'Avisarme de cada reserva web', trigger_type: 'booking_requested', actions: ['send_admin_push'] },
  { name: t('Confirmar {el|la:cita} {cita} por WhatsApp'), trigger_type: 'appointment_created', actions: ['send_whatsapp'] },
  { name: 'Atender yo los chats con estrella', trigger_type: 'chat_starred', actions: ['pause_ai', 'send_admin_push'] },
];

export function nodosDePlantilla(plantilla: Plantilla): AutomationNode[] {
  return plantilla.actions.flatMap((action) => {
    const preset = ACTION_CATALOG.find((item) => item.action === action);
    if (!preset) return [];
    return [{ id: `act_${action}`, type: 'action', action, label: preset.label, enabled: true, config: { ...preset.defaultConfig } }];
  });
}
