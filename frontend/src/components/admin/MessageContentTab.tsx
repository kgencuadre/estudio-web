import { useState } from 'react';
import { usePublicStudio } from '../usePublicStudio';
import { TemplatePreview } from './mensajes/TemplatePreview';
import { Check, Mail, MessageSquareText, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import type { MessageContentSettingsData } from '../../types';
import { t } from '../../lib/terms';

interface Props {
  settings: MessageContentSettingsData;
  setSettings: React.Dispatch<React.SetStateAction<MessageContentSettingsData>>;
  onSave: () => Promise<void>;
  saving: boolean;
  saved: boolean;
}

const TEMPLATE_HELP: Record<string, string> = {
  appointment_confirmation: t('Se usa automáticamente al agendar {un|una:cita} {cita} y también al elegir Confirmación de {cita} en Correos.'),
  gallery_link: 'Mensaje para entregar una galería lista.',
  followup: 'Mensaje predeterminado de seguimiento.',
  policies: t('Mensaje predeterminado para compartir las políticas {del|de la negocio}.'),
};

const VARIABLES = '{name}, {first_name}, {studio_name}, {package_name}, {date}, {time}, {duration}, {assigned_to}, {amount}, {notes}, {policies}, {gallery_url}, {gallery_pin}';
const BUILT_IN_TEMPLATES = new Set(['appointment_confirmation', 'appointment_pending', 'appointment_confirmed', 'appointment_completed', 'appointment_cancelled', 'appointment_updated', 'gallery_link', 'followup', 'policies']);

export function MessageContentTab({ settings, setSettings, onSave, saving, saved }: Props) {
  const templates = Object.entries(settings.email_templates);
  const studioName = usePublicStudio()?.studio_name ?? t('Tu {negocio}');
  const [newTemplateLabel, setNewTemplateLabel] = useState('');
  const [newTemplateSubject, setNewTemplateSubject] = useState('');
  const [newTemplateBody, setNewTemplateBody] = useState('');
  const updateTemplate = (key: string, field: 'subject' | 'body', value: string) => setSettings((current) => ({
    ...current,
    email_templates: { ...current.email_templates, [key]: { ...current.email_templates[key], [field]: value } },
  }));
  const updateTemplateLabel = (key: string, label: string) => setSettings((current) => ({ ...current, email_templates: { ...current.email_templates, [key]: { ...current.email_templates[key], label } } }));
  const addTemplate = () => {
    const label = newTemplateLabel.trim();
    const id = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 50);
    if (!id || settings.email_templates[id]) return;
    setSettings((current) => ({ ...current, email_templates: { ...current.email_templates, [id]: { label, subject: newTemplateSubject.trim() || 'Información de {studio_name}', body: newTemplateBody.trim() || 'Hola {name},\n\n\n{studio_name}' } } }));
    setNewTemplateLabel(''); setNewTemplateSubject(''); setNewTemplateBody('');
  };

  return <div className="mx-auto max-w-5xl space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div><h2 className="text-lg font-bold text-white">Mensajes y respuestas</h2><p className="mt-1 text-sm text-zinc-400">Edita los correos automáticos y cómo responde el asistente cuando no puede usar una API.</p></div>
      <button type="button" disabled={saving} onClick={() => void onSave()} className="min-h-11 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-zinc-950 disabled:opacity-50"><Save className="h-4 w-4" />{saving ? 'Guardando…' : saved ? 'Guardado' : 'Guardar cambios'}</button>
    </div>

    <details className="group rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <summary className="min-h-11 flex cursor-pointer list-none items-start gap-3"><span className="rounded-xl bg-amber-400/10 p-2 text-amber-300"><Mail className="h-5 w-5" /></span><div><h3 className="font-semibold text-white">Correos predeterminados</h3><p className="text-xs text-zinc-400">Estas plantillas se aplican al redactar y en las automatizaciones.</p></div><span className="ml-auto text-zinc-500 transition group-open:rotate-180">⌄</span></summary>
      <div className="mt-4 space-y-4">
      <p className="text-xs text-zinc-500">Variables disponibles: {VARIABLES}</p>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
        <input type="checkbox" checked={settings.appointment_email_enabled} onChange={(e) => setSettings((current) => ({ ...current, appointment_email_enabled: e.target.checked }))} className="mt-0.5 accent-amber-400" />
        <span><span className="block text-sm font-medium text-zinc-100">{t('Enviar correo al crear {un|una:cita} {cita}')}</span><span className="block text-xs text-zinc-500">Elige la plantilla según su estado inicial (pendiente o confirmada). Se envía al correo registrado; requiere Gmail u SMTP conectado.</span></span>
      </label>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {templates.map(([key, template]) => <details key={key} className="group rounded-xl border border-zinc-800 bg-zinc-950 p-4">
          <summary className="min-h-11 flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-zinc-100"><span className="truncate">{template.label}</span><span className="ml-auto text-zinc-500 transition group-open:rotate-180">⌄</span></summary>
          <div className="mt-3 space-y-2"><div className="flex items-center gap-2"><input value={template.label} onChange={(e) => updateTemplateLabel(key, e.target.value)} aria-label={`Nombre de plantilla: ${template.label}`} className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-semibold text-zinc-100" />{!BUILT_IN_TEMPLATES.has(key) && <button type="button" onClick={() => setSettings((current) => { const next = { ...current.email_templates }; delete next[key]; return { ...current, email_templates: next }; })} title="Eliminar plantilla" aria-label={`Eliminar plantilla ${template.label}`} className="min-h-11 rounded-lg p-2 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 className="h-4 w-4" /></button>}</div><p className="text-xs text-zinc-500">{TEMPLATE_HELP[key] || 'Plantilla editable para una automatización.'}</p>
          <input value={template.subject} onChange={(e) => updateTemplate(key, 'subject', e.target.value)} aria-label={`Asunto: ${template.label}`} placeholder="Asunto del correo" className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" />
          <textarea rows={7} value={template.body} onChange={(e) => updateTemplate(key, 'body', e.target.value)} aria-label={`Mensaje: ${template.label}`} placeholder="Contenido del correo" className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm leading-relaxed text-white" />
          <TemplatePreview subject={template.subject} body={template.body} studioName={studioName} />
          </div>
        </details>)}
      </div>
      <details className="rounded-xl border border-zinc-800 bg-zinc-950 p-4"><summary className="min-h-11 cursor-pointer text-sm font-medium text-amber-300">Añadir una plantilla</summary><div className="mt-3 grid gap-2"><input value={newTemplateLabel} onChange={(e) => setNewTemplateLabel(e.target.value)} placeholder={t('Nombre, por ejemplo: Recordatorio de {cita}')} className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" /><input value={newTemplateSubject} onChange={(e) => setNewTemplateSubject(e.target.value)} placeholder="Asunto (opcional)" className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" /><textarea rows={3} value={newTemplateBody} onChange={(e) => setNewTemplateBody(e.target.value)} placeholder="Mensaje (opcional)" className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" /><button type="button" disabled={!newTemplateLabel.trim()} onClick={addTemplate} className="min-h-11 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-zinc-800 px-3 text-sm text-zinc-100 disabled:opacity-40"><Plus className="h-4 w-4" />Crear plantilla</button></div></details>
      </div>
    </details>

    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div className="flex items-start gap-3"><span className="rounded-xl bg-sky-400/10 p-2 text-sky-300"><Sparkles className="h-5 w-5" /></span><div><h3 className="font-semibold text-white">IA con API</h3><p className="text-xs text-zinc-400">Estas instrucciones adicionales se agregan a Entrenamiento IA cuando hay un proveedor disponible. Las instrucciones completas se siguen editando en esa pestaña.</p></div></div>
      <textarea rows={5} value={settings.ai_guidance} onChange={(e) => setSettings((current) => ({ ...current, ai_guidance: e.target.value }))} placeholder={t('Ej.: Cuando confirmes {un|una:cita} {cita}, repite fecha, hora y duración. No prometas servicios que no estén en el panel.')} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm leading-relaxed text-white" />
    </section>

    <details className="group rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <summary className="min-h-11 flex cursor-pointer list-none items-start gap-3"><span className="rounded-xl bg-emerald-400/10 p-2 text-emerald-300"><MessageSquareText className="h-5 w-5" /></span><div><h3 className="font-semibold text-white">IA sin API o cuando las API fallan</h3><p className="text-xs text-zinc-400">Respuestas de respaldo deterministas. La variable disponible es {'{studio_name}'}.</p></div><span className="ml-auto text-zinc-500 transition group-open:rotate-180">⌄</span></summary>
      <div className="mt-4 space-y-4">
      <div className="grid grid-cols-1 gap-3">
        {([
          ['booking', t('Consultas de precios, {servicios} y reservas')],
          ['gallery', 'Consultas sobre galerías o entrega de fotos'],
          ['general', 'Saludo y consultas generales'],
        ] as const).map(([key, label]) => <label key={key} className="space-y-1.5 text-xs font-medium text-zinc-300">{label}<textarea rows={3} value={settings.ai_fallback[key]} onChange={(e) => setSettings((current) => ({ ...current, ai_fallback: { ...current.ai_fallback, [key]: e.target.value } }))} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm leading-relaxed text-white" /></label>)}
      </div>
      </div>
    </details>

    <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSave()} className="min-h-11 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-zinc-950 disabled:opacity-50">{saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}{saving ? 'Guardando…' : saved ? 'Guardado' : 'Guardar cambios'}</button></div>
  </div>;
}
