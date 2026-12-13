import { t } from '../../../lib/terms';
// Datos de ejemplo para ver una plantilla rellenada antes de guardarla.
const SAMPLE: Record<string, string> = {
  name: 'Camila Rojas',
  first_name: 'Camila',
  package_name: t('{Cita}'),
  date: '20-12-2026',
  time: '16:00',
  duration: '60',
  assigned_to: 'el equipo',
  amount: '80000',
  notes: 'Traer dos cambios de ropa',
  policies: 'Tus políticas de servicio',
  gallery_url: 'https://tu-web/cliente/galeria/ejemplo',
  gallery_pin: 'PIN de acceso: 1234',
};

export function TemplatePreview({ subject, body, studioName }: { subject: string; body: string; studioName: string }) {
  const values = { ...SAMPLE, studio_name: studioName };
  const render = (text: string) => Object.entries(values).reduce((result, [key, value]) => result.replaceAll(`{${key}}`, value), text);

  return (
    <div className="rounded-lg border border-dashed border-zinc-700 p-3">
      <p className="text-xs text-zinc-400">{t('Así lo recibe {el|la:cliente} {cliente} (datos de ejemplo, sin guardar)')}</p>
      <p className="mt-2 break-words text-sm font-semibold text-zinc-100">{render(subject)}</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-zinc-300">{render(body)}</p>
    </div>
  );
}
