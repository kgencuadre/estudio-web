import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';
import { Button, buttonClass } from '../../ui/Button';
import { formatDay, type FreeDay } from './bookingForm';

const FIRST_DAYS = 12;

export function BookingWhen({ onPick }: { onPick: (date: string, time: string) => void }) {
  const [days, setDays] = useState<FreeDay[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState('');
  const [all, setAll] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    apiFetch<{ days: FreeDay[] }>('/api/availability')
      .then((data) => { if (active) setDays(data.days); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  const times = days?.find((day) => day.date === selected)?.times ?? [];
  const choice = (active: boolean) => `${buttonClass(active ? 'primary' : 'secondary')} w-full`;

  return (
    <div className="space-y-4">
      {failed && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-ui-danger">
          No pudimos cargar las fechas libres. <Button variant="secondary" onClick={() => setAttempt(attempt + 1)}>Reintentar</Button>
        </div>
      )}
      {!failed && !days && <p className="text-sm text-ui-muted">Buscando fechas libres…</p>}
      {days?.length === 0 && <p className="text-sm text-ui-muted">No quedan fechas libres en la web. Escríbenos y la coordinamos.</p>}
      {!!days?.length && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {(all ? days : days.slice(0, FIRST_DAYS)).map((day) => (
            <li key={day.date}>
              <button type="button" data-date={day.date} aria-pressed={day.date === selected} className={choice(day.date === selected)} onClick={() => setSelected(day.date)}>{formatDay(day.date)}</button>
            </li>
          ))}
        </ul>
      )}
      {!all && (days?.length ?? 0) > FIRST_DAYS && <Button variant="quiet" onClick={() => setAll(true)}>Ver más fechas</Button>}
      {times.length > 0 && (
        <div role="group" aria-label={`Horas libres el ${formatDay(selected, true)}`} className="border-t border-ui-border pt-4">
          <p className="mb-3 text-sm font-semibold">Horas libres el {formatDay(selected, true)}</p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {times.map((time) => <li key={time}><button type="button" className={choice(false)} onClick={() => onPick(selected, time)}>{time}</button></li>)}
          </ul>
        </div>
      )}
      <Button variant="quiet" onClick={() => onPick('', '')}>Aún no sé la fecha</Button>
    </div>
  );
}
