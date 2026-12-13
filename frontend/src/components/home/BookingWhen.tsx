import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';
import { Button } from '../../ui/Button';
import { SelectField, TextField } from '../../ui/Field';
import { formatDay, type FreeDay } from './bookingForm';

function useFreeDays() {
  const [days, setDays] = useState<FreeDay[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    apiFetch<{ days: FreeDay[] }>('/api/availability')
      .then((data) => { if (active) setDays(data.days); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  return { days, failed, retry: () => setAttempt(attempt + 1) };
}

export function BookingWhen({ label, initialDate, onPick }: { label: string; initialDate: string; onPick: (date: string, time: string) => void }) {
  const { days, failed, retry } = useFreeDays();
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState('');
  const times = days?.find((day) => day.date === date)?.times ?? [];
  const chosenTime = times.includes(time) ? time : '';

  return (
    <div className="space-y-4">
      {failed && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-ui-danger">
          No pudimos cargar las fechas libres. <Button variant="secondary" onClick={retry}>Reintentar</Button>
        </div>
      )}
      {!failed && !days && <p className="text-sm text-ui-muted">Buscando fechas libres…</p>}
      {days?.length === 0 && <p className="text-sm text-ui-muted">No quedan fechas libres en la web. Escríbenos y la coordinamos.</p>}
      {!!days?.length && (
        <>
          <TextField id="reserva-fecha" label={label} type="date" min={days[0].date} max={days[days.length - 1].date} value={date}
            hint={`Primer día libre: ${formatDay(days[0].date, true)}`} onChange={(event) => setDate(event.target.value)} />
          {date && !times.length && <p role="status" className="text-sm text-ui-danger">No hay horas libres ese día. Prueba con otro.</p>}
          {times.length > 0 && (
            <SelectField id="reserva-hora" label="Hora" value={chosenTime} onChange={(event) => setTime(event.target.value)}>
              <option value="">Elige una hora</option>
              {times.map((option) => <option key={option} value={option}>{option}</option>)}
            </SelectField>
          )}
          <Button className="w-full" disabled={!chosenTime} onClick={() => onPick(date, chosenTime)}>Continuar</Button>
        </>
      )}
      <Button variant="quiet" onClick={() => onPick('', '')}>Aún no sé la fecha</Button>
    </div>
  );
}
