import { apiFetch, setAdminToken } from '../../api';
import { DIAS, diasDeAtencion } from '../agenda/horario';
import type { Words } from '../../lib/terms';

export type Rubro = { id: string; name: string; words: Words };
export type Estado = {
  pending: boolean; rubro: string; studio_name: string; contact_phone: string; contact_email: string;
  address: string; booking_times: string; booking_weekdays: string; rubros: Rubro[];
};

export type Formulario = {
  rubro: string; studio_name: string; contact_phone: string; contact_email: string; address: string;
  dias: string[]; booking_times: string; servicio: string; precio: string; actual: string; nueva: string; repetida: string;
};

export const MIN_CLAVE = 10;

export const formularioDe = (estado: Estado): Formulario => ({
  rubro: estado.rubro,
  studio_name: estado.studio_name,
  contact_phone: estado.contact_phone,
  contact_email: estado.contact_email,
  address: estado.address,
  dias: diasDeAtencion(estado.booking_weekdays).filter((d) => Number(d) <= DIAS.length),
  booking_times: estado.booking_times,
  servicio: '', precio: '', actual: '', nueva: '', repetida: '',
});

/** Lo que impide pasar del paso, o vacío si está completo. */
export function falta(paso: number, f: Formulario): string {
  if (paso === 1 && !f.studio_name.trim()) return 'Escribe el nombre.';
  if (paso === 2 && !f.dias.length) return 'Marca al menos un día.';
  if (paso === 2 && !f.booking_times.trim()) return 'Escribe al menos una hora.';
  if (paso === 3 && f.servicio.trim() && !(Number(f.precio) >= 0 && f.precio.trim())) return 'Escribe el precio (puede ser 0).';
  if (paso === 4 && (f.actual || f.nueva || f.repetida)) {
    if (!f.actual) return 'Escribe la contraseña actual.';
    if (f.nueva.length < MIN_CLAVE) return `La nueva necesita al menos ${MIN_CLAVE} caracteres.`;
    if (f.nueva !== f.repetida) return 'Las contraseñas nuevas no coinciden.';
  }
  return '';
}

export async function cambiarClave(f: Formulario): Promise<void> {
  const respuesta = await apiFetch<{ token: string }>(
    '/api/admin/password', { method: 'POST', body: JSON.stringify({ current: f.actual, new: f.nueva }) }, true,
  );
  setAdminToken(respuesta.token);
}

export async function guardar(f: Formulario): Promise<void> {
  const { rubro, studio_name, contact_phone, contact_email, address, booking_times } = f;
  const service = f.servicio.trim() ? { name: f.servicio.trim(), price: Number(f.precio) } : null;
  await apiFetch('/api/admin/setup', {
    method: 'PUT',
    body: JSON.stringify({
      rubro, studio_name, contact_phone, contact_email, address, booking_times,
      booking_weekdays: f.dias.join(','), service,
    }),
  }, true);
}
