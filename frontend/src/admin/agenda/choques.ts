// Las mismas cuentas que hace el servidor (services/agenda.py), para avisar antes de guardar.
import type { Appointment } from '../../types';

const minutos = (hora: string) => {
  const [h, m] = hora.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
const hora = (total: number) => `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

export interface CitaPropuesta {
  date: string;
  time: string;
  duration_minutes: number;
  status: string;
}

export function choque(citas: Appointment[], nueva: CitaPropuesta, excluir: number | null): string {
  if (!nueva.date || !nueva.time || nueva.status === 'cancelada') return '';
  const inicio = minutos(nueva.time);
  const fin = inicio + (nueva.duration_minutes || 60);
  const otra = citas.find((c) => {
    if (c.id === excluir || c.date !== nueva.date || c.status === 'cancelada') return false;
    const desde = minutos(c.time);
    return inicio < desde + (c.duration_minutes || 60) && desde < fin;
  });
  if (!otra) return '';
  const desde = minutos(otra.time);
  return `Choca con «${otra.title}» (${hora(desde)} a ${hora(desde + (otra.duration_minutes || 60))}).`;
}
