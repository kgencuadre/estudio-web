import { useState, type FormEvent } from 'react';
import { apiFetch, esAtencion } from '../../../../api';
import { money } from '../../../../admin/inicio/pendientes';
import { t } from '../../../../lib/terms';
import type { Package } from '../../../../types';
import { FIELD, PRIMARY } from './estilos';
import { dayName, today, type Dia } from './useVenta';

type Props = {
  tab: 'agendar' | 'pedido' | 'cobro';
  clientId: number | null;
  onSaveClient: () => Promise<void>;
  service?: Package;
  days: Dia[];
  onDone: (text: string) => void;
};

const post = (url: string, body: object) => apiFetch(url, { method: 'POST', body: JSON.stringify(body) }, true);

/** Cita, pedido o cobro para quien escribe. Al terminar deja el aviso escrito en la caja. */
export function Acciones({ tab, clientId, onSaveClient, service, days, onDone }: Props) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('transferencia');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const day = days.find((d) => d.date === date) ?? days[0];
  const hour = day?.times.includes(time) ? time : day?.times[0];

  const run = async (action: () => Promise<string | void>) => {
    setBusy(true);
    setError('');
    try {
      const notice = await action();
      if (notice) onDone(notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    }
    setBusy(false);
  };

  if (!clientId) {
    return esAtencion() ? (
      <p className="text-zinc-400">{t('Quien administra debe añadir este contacto a {Clientes} primero.')}</p>
    ) : (
      <button type="button" disabled={busy} onClick={() => void run(onSaveClient)} className={PRIMARY}>{t('Añadir a {Clientes}')}</button>
    );
  }

  const actions: Record<Props['tab'], () => Promise<string>> = {
    agendar: async () => {
      await post('/api/admin/appointments', {
        title: service!.name, client_id: clientId, date: day.date, time: hour, duration_minutes: service!.duration_minutes || 60,
      });
      return `Quedó agendado: ${service!.name}, ${dayName(day.date)} a las ${hour}.`;
    },
    pedido: async () => {
      await post('/api/admin/orders', { client_id: clientId, items: [{ package_id: service!.id, quantity: Number(quantity) }] });
      return `Anoté tu pedido: ${quantity} × ${service!.name}, total ${money(service!.price * Number(quantity))}.`;
    },
    cobro: async () => {
      await post(`/api/admin/clients/${clientId}/payments`, { amount: Number(amount), paid_on: today(), method });
      return `Recibimos tu pago de ${money(Number(amount))}. ¡Gracias!`;
    },
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(actions[tab]);
  };
  const missing = tab === 'cobro' ? false : !service || (tab === 'agendar' && !day);

  return (
    <form onSubmit={submit} className="space-y-2">
      {tab === 'agendar' && (day ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] gap-2">
          <label>Día
            <select value={day.date} onChange={(e) => setDate(e.target.value)} className={FIELD}>
              {days.map((d) => <option key={d.date} value={d.date}>{dayName(d.date)}</option>)}
            </select>
          </label>
          <label>Hora
            <select value={hour} onChange={(e) => setTime(e.target.value)} className={FIELD}>
              {day.times.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
        </div>
      ) : <p className="text-zinc-400">No quedan horas libres en la agenda.</p>)}
      {tab === 'pedido' && (
        <label className="block">Cantidad
          <input type="number" inputMode="numeric" required min="1" max="10000" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} className={FIELD} />
        </label>
      )}
      {tab === 'cobro' && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
          <label>Monto
            <input type="number" inputMode="decimal" required min="1" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className={FIELD} />
          </label>
          <label>Medio
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={FIELD}>
              {['transferencia', 'efectivo', 'tarjeta', 'otro'].map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
        </div>
      )}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      <button type="submit" disabled={busy || missing} className={PRIMARY}>
        {tab === 'agendar' ? 'Agendar' : tab === 'pedido' ? 'Crear pedido' : 'Registrar cobro'}
      </button>
    </form>
  );
}
