import type { AutomationNode, AutomationWorkflow } from '../../../types';
import type { AutomationsTabProps } from './catalogo';
import { t } from '../../../lib/terms';

type Props = Pick<AutomationsTabProps, 'colorOptions' | 'messageTemplates' | 'onUpdateNodeConfig'> & {
  wf: AutomationWorkflow;
  node: AutomationNode;
};

export function ConfigNodo({ wf, node, colorOptions, messageTemplates, onUpdateNodeConfig }: Props) {
  return (
    <>
      {node.type === 'condition' && (
        <div className="mt-3 space-y-2 border-t border-zinc-800 pt-2.5 text-xs">
          <select
            aria-label="Campo de la condición"
            value={node.config.field || 'package_name'}
            onChange={async (e) => {
              const field = e.target.value;
              await onUpdateNodeConfig(wf, node.id, 'field', field);
              if (field !== 'amount' && ['gte', 'lte'].includes(node.config.operator || '')) {
                await onUpdateNodeConfig(wf, node.id, 'operator', 'contains');
              }
            }}
            className="min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
          >
            <option value="package_name">{t('{Servicio}')}</option>
            <option value="amount">Monto ($ CLP)</option>
            <option value="channel">Canal (web / whatsapp)</option>
            <option value="chat_label">Etiqueta del chat</option>
            <option value="phone">Teléfono</option>
            <option value="date">{t('Fecha de {cita}')}</option>
            <option value="time">{t('Hora de {cita}')}</option>
            <option value="status">{t('Estado de {cita}')}</option>
            <option value="name">Nombre</option>
            <option value="email">Correo electrónico</option>
            <option value="notes">Mensaje / notas</option>
          </select>
          <select
            aria-label="Comparación"
            value={node.config.operator || 'contains'}
            onChange={(e) => onUpdateNodeConfig(wf, node.id, 'operator', e.target.value)}
            className="min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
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
            aria-label="Valor a comparar"
            placeholder={node.config.operator === 'not_empty' ? 'No requiere valor' : 'Valor a comparar (ej: 50000 o Book)'}
            defaultValue={node.config.value || ''}
            disabled={node.config.operator === 'not_empty'}
            onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'value', e.target.value)}
            className="min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
          />
        </div>
      )}

      {node.action === 'create_client' && (
        <div className="mt-3 space-y-2 border-t border-zinc-800 pt-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-zinc-400">Etiqueta:</span>
            <input
              type="text"
              aria-label={t('Etiqueta {del|de la:cliente} {cliente}')}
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
              aria-label={t('Estado de {el|la:cita} {cita}')}
              defaultValue={node.config.status || 'confirmada'}
              onChange={(e) => onUpdateNodeConfig(wf, node.id, 'status', e.target.value)}
              className="min-h-11 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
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
            aria-label="Etiqueta a asignar"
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
            aria-label="Nota automática"
            defaultValue={node.config.note || 'Seguimiento ({package_name})'}
            onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'note', e.target.value)}
            className="min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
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
              aria-label="Expira en días"
              defaultValue={node.config.expires_days || ''}
              onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'expires_days', e.target.value)}
              className="min-h-11 w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
            />
          </div>
        </div>
      )}

      {(node.action === 'send_whatsapp' || node.action === 'send_instagram') && (
        <div className="mt-3 space-y-1.5 border-t border-zinc-800 pt-2.5 text-xs">
          <span className="text-xs leading-4 text-zinc-400">
            Variables: {'{name}'}, {'{package_name}'}, {'{date}'}, {'{time}'}, {'{notes}'}. Requiere credenciales de WhatsApp o Meta.
          </span>
          <textarea
            rows={2}
            aria-label="Mensaje"
            defaultValue={node.config.message || ''}
            onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'message', e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
          />
        </div>
      )}

      {node.action === 'send_email' && (
        <div className="mt-3 space-y-1.5 border-t border-zinc-800 pt-2.5 text-xs">
          <span className="text-xs leading-4 text-zinc-400">
            Variables: {'{name}'}, {'{package_name}'}, {'{date}'}, {'{gallery_url}'}, {'{gallery_pin}'}, {'{policies}'}. Requiere SMTP configurado.
          </span>
          <label className="block text-zinc-400">Plantilla editable
            <select value={node.config.template_id || 'appointment_confirmation'} onChange={(e) => onUpdateNodeConfig(wf, node.id, 'template_id', e.target.value)} className="min-h-11 mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-2 text-xs text-white">
              {Object.entries(messageTemplates).map(([key, template]) => <option key={key} value={key}>{template.label}</option>)}
            </select>
          </label>
          <p className="text-xs text-zinc-400">Si dejas asunto y cuerpo vacíos, se usará el texto de la plantilla elegida. Puedes sobreescribirlo abajo.</p>
          <input
            type="text"
            aria-label="Asunto del correo"
            defaultValue={node.config.subject || ''}
            onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'subject', e.target.value)}
            placeholder="Asunto..."
            className="min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
          />
          <textarea
            rows={2}
            aria-label="Cuerpo del correo"
            defaultValue={node.config.body || ''}
            onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'body', e.target.value)}
            placeholder="Cuerpo del correo..."
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
          />
        </div>
      )}

      {node.action === 'send_admin_push' && (
        <div className="mt-3 space-y-1.5 border-t border-zinc-800 pt-2.5 text-xs">
          <p className="text-xs leading-4 text-zinc-400">Este aviso solo se envía a los dispositivos suscritos desde una sesión de administración.</p>
          <input
            type="text"
            aria-label="Texto del aviso"
            defaultValue={node.config.message || 'Se ejecutó {workflow}'}
            onBlur={(e) => onUpdateNodeConfig(wf, node.id, 'message', e.target.value)}
            className="min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          />
        </div>
      )}
    </>
  );
}
