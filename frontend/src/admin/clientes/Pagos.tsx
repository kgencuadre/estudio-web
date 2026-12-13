import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ReceiptText } from 'lucide-react';
import type { Client } from '../../types';
import { ApiError, apiFetch } from '../../api';
import { todayIso } from '../../components/portal/format';
import { balance, money } from '../inicio/pendientes';
import { entregarComprobante } from './comprobante';
import { t } from '../../lib/terms';

const MEDIOS = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta', otro: 'Otro' } as const;
const CAMPO = 'min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white';
const BOTON = 'min-h-11 rounded-lg px-4 text-sm font-semibold disabled:opacity-60';

interface Abono {
  id: number;
  amount: number;
  paid_on: string;
  method: keyof typeof MEDIOS;
}

const fechaCorta = (iso: string) => iso.split('-').reverse().join('/');
const mensaje = (e: unknown, otro: string) => (e instanceof Error ? e.message : otro);

function Formulario({ clientId, onSaved, onCancel }: { clientId: number; onSaved: () => Promise<void>; onCancel: () => void }) {
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(todayIso);
  const [method, setMethod] = useState<keyof typeof MEDIOS>('transferencia');
  const [error, setError] = useState('');
  const [excede, setExcede] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async (allowCredit: boolean) => {
    setBusy(true);
    setError('');
    try {
      const body = { amount: Number(amount), paid_on: paidOn, method, allow_credit: allowCredit };
      await apiFetch(`/api/admin/clients/${clientId}/payments`, { method: 'POST', body: JSON.stringify(body) }, true);
      await onSaved();
    } catch (e) {
      setExcede(e instanceof ApiError && e.data.needs_confirmation === true);
      setError(mensaje(e, 'No se pudo guardar el abono'));
    } finally {
      setBusy(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save(false);
  };

  return (
    <form onSubmit={submit} className="space-y-2 border-t border-zinc-800 pt-2">
      <label className="block text-xs text-zinc-400">Monto
        <input type="number" inputMode="numeric" min="1" step="any" required value={amount} onChange={(e) => { setAmount(e.target.value); setExcede(false); setError(''); }} className={CAMPO} />
      </label>
      <label className="block text-xs text-zinc-400">Fecha
        <input type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={CAMPO} />
      </label>
      <label className="block text-xs text-zinc-400">Medio de pago
        <select value={method} onChange={(e) => setMethod(e.target.value as keyof typeof MEDIOS)} className={CAMPO}>
          {Object.entries(MEDIOS).map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
        </select>
      </label>
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {excede
          ? <button type="button" disabled={busy} onClick={() => save(true)} className={`${BOTON} bg-amber-400 text-zinc-950`}>Registrar de todos modos</button>
          : <button type="submit" disabled={busy} className={`${BOTON} bg-amber-400 text-zinc-950`}>Guardar abono</button>}
        <button type="button" onClick={onCancel} className={`${BOTON} bg-zinc-800 text-zinc-100`}>Cancelar</button>
      </div>
    </form>
  );
}

/** Saldo, abonos y comprobantes de un cliente. */
export function Pagos({ client, onPaid }: { client: Client; onPaid: () => Promise<void> }) {
  const [abonos, setAbonos] = useState<Abono[]>([]);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState(false);
  const load = useCallback(async () => {
    try {
      setAbonos(await apiFetch<Abono[]>(`/api/admin/clients/${client.id}/payments`, {}, true));
    } catch (e) {
      setError(mensaje(e, 'No se pudieron cargar los abonos'));
    }
  }, [client.id]);
  useEffect(() => { void load(); }, [load]);

  const saved = async () => {
    setAbierto(false);
    await Promise.all([load(), onPaid()]);
  };
  const comprobante = async (id: number) => {
    setError('');
    try {
      await entregarComprobante(id);
    } catch (e) {
      setError(mensaje(e, 'No se pudo generar el comprobante'));
    }
  };
  const cifras = [
    ['Total', money(client.total_amount || 0), 'text-white'],
    ['Pagado', money(client.amount_paid || 0), 'text-emerald-400'],
    ['Saldo', money(balance(client)), balance(client) > 0 ? 'text-amber-300' : 'text-white'],
  ];

  return (
    <section aria-label="Pagos" className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-sm">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Pagos</h4>
      <p className="text-zinc-300">{client.package_name || t('Sin {servicio}')}</p>
      <dl className="grid grid-cols-3 gap-2">
        {cifras.map(([nombre, valor, color]) => (
          <div key={nombre}>
            <dt className="text-xs text-zinc-400">{nombre}</dt>
            <dd className={`font-bold ${color}`}>{valor}</dd>
          </div>
        ))}
      </dl>
      <ul className="space-y-1.5">
        {abonos.map((a) => (
          <li key={a.id} className="flex items-center gap-2">
            <p className="min-w-0 flex-1">
              <span className="font-medium text-white">{money(a.amount)}</span>
              <span className="block text-xs text-zinc-400">{fechaCorta(a.paid_on)} · {MEDIOS[a.method]}</span>
            </p>
            <button type="button" onClick={() => comprobante(a.id)} aria-label={`Comprobante del ${fechaCorta(a.paid_on)} por ${money(a.amount)}`} className={`${BOTON} inline-flex shrink-0 items-center gap-1.5 bg-zinc-800 text-zinc-100`}>
              <ReceiptText className="h-4 w-4" aria-hidden="true" /> Comprobante
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
      {abierto
        ? <Formulario clientId={client.id} onSaved={saved} onCancel={() => setAbierto(false)} />
        : <button type="button" onClick={() => setAbierto(true)} className={`${BOTON} w-full bg-emerald-500 text-zinc-950`}>Registrar abono</button>}
    </section>
  );
}
