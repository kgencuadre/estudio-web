// Horario de atención y días bloqueados: los mismos datos que usa la reserva de la web.
import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';

export interface Horario {
  booking_times: string;
  booking_weekdays: string;
  booking_blocked_dates: string;
}

export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const HORAS_POR_DEFECTO = '10:00, 11:00, 12:00, 15:00, 16:00, 17:00';

export const lista = (valor: string) => valor.split(',').map((v) => v.trim()).filter(Boolean);
// Vacío significa «todos los días», igual que en el servidor.
export const diasDeAtencion = (valor: string) => (lista(valor).length ? lista(valor) : DIAS.map((_, i) => String(i + 1)));

export function avisoDeHorario(horario: Horario | null, fecha: string): string {
  if (!horario || !fecha) return '';
  if (lista(horario.booking_blocked_dates).includes(fecha)) return 'Ese es un día bloqueado en tu horario.';
  const dia = String(((new Date(`${fecha}T12:00:00`).getDay() + 6) % 7) + 1);
  return diasDeAtencion(horario.booking_weekdays).includes(dia) ? '' : 'Ese día no atiendes según tu horario.';
}

export function useHorario() {
  const [horario, setHorario] = useState<Horario | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<Horario>('/api/admin/site-settings', {}, true)
      .then(setHorario)
      .catch(() => setError('No se pudo cargar el horario.'));
  }, []);

  const guardar = async (nuevo: Horario) => {
    const { booking_times, booking_weekdays, booking_blocked_dates } = nuevo;
    const guardado = await apiFetch<Horario>('/api/admin/site-settings', {
      method: 'PUT', body: JSON.stringify({ booking_times, booking_weekdays, booking_blocked_dates }),
    }, true);
    setHorario(guardado);
  };

  return { horario, error, guardar };
}
