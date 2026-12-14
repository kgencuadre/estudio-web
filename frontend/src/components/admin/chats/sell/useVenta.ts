import { useEffect, useState } from 'react';
import { apiFetch } from '../../../../api';
import { on } from '../../../../lib/modules';
import type { Package } from '../../../../types';

export type Dia = { date: string; times: string[] };

export const DAYS_OFFERED = 3;

/** «2026-12-16» como «miércoles 16 de diciembre». */
export const dayName = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');

export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** El catálogo activo y las horas libres, las mismas que ve la web. */
export function useVenta() {
  const [services, setServices] = useState<Package[]>();
  const [days, setDays] = useState<Dia[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([apiFetch<Package[]>('/api/packages'), on('agenda') ? apiFetch<{ days: Dia[] }>('/api/availability') : { days: [] }])
      .then(([catalog, agenda]) => {
        setServices(catalog);
        setDays(agenda.days);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo.'));
  }, []);

  return { services, days, error };
}
