import { useState } from 'react';
import { X } from 'lucide-react';
import { esAtencion } from '../../../../api';
import { money } from '../../../../admin/inicio/pendientes';
import { on } from '../../../../lib/modules';
import { t } from '../../../../lib/terms';
import type { Package } from '../../../../types';
import { Acciones } from './Acciones';
import { FIELD, PRIMARY } from './estilos';
import { DAYS_OFFERED, dayName, useVenta, type Dia } from './useVenta';

export type Venta = {
  clientId: number | null;
  onSaveClient: () => Promise<void>;
  /** Deja el texto (y la foto) en la caja para revisarlo antes de enviar. */
  onInsert: (text: string, file?: File) => void;
  onClose: () => void;
};

const TABS = { ficha: 'Ficha', horas: 'Horas', agendar: '{Cita}', pedido: 'Pedido', cobro: 'Cobro' };
export type Tab = keyof typeof TABS;

// Solo lo que el rubro usa; pedidos y cobros son del dueño.
const allowed = (id: Tab) => {
  if (id === 'horas' || id === 'agendar') return on('agenda');
  if (id === 'pedido') return on('pedidos') && !esAtencion();
  return id !== 'cobro' || !esAtencion();
};

const card = (service: Package) =>
  [service.name, service.description, service.deliverables, money(service.price)].map((part) => part?.trim()).filter(Boolean).join('\n');

const freeHours = (days: Dia[]) =>
  ['Tengo estas horas libres:', ...days.slice(0, DAYS_OFFERED).map((day) => `• ${dayName(day.date)}: ${day.times.join(', ')}`), '¿Cuál te acomoda?'].join('\n');

async function photoOf(service: Package): Promise<File | undefined> {
  if (!service.photo_url) return undefined;
  const response = await fetch(service.photo_url);
  if (!response.ok) throw new Error('No se pudo traer la foto.');
  const blob = await response.blob();
  return new File([blob], 'ficha.jpg', { type: blob.type });
}

/** Catálogo, agenda y cuenta sin salir de la conversación. */
export function Vender({ clientId, onSaveClient, onInsert, onClose }: Venta) {
  const { services, days, error } = useVenta();
  const [tab, setTab] = useState<Tab>('ficha');
  const [serviceId, setServiceId] = useState<number>();
  const [failure, setFailure] = useState('');
  const tabs = (Object.keys(TABS) as Tab[]).filter(allowed);
  const service = services?.find((s) => s.id === serviceId) ?? services?.[0];

  const sendCard = async () => {
    if (!service) return;
    try {
      onInsert(card(service), await photoOf(service));
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'No se pudo preparar la ficha.');
    }
  };

  return (
    <section data-vender aria-label="Vender desde el chat" className="max-h-[55dvh] overflow-y-auto border-b border-zinc-800 p-3 text-xs text-zinc-300">
      <div className="flex items-center gap-1">
        <div role="tablist" className="flex min-w-0 flex-1 flex-wrap gap-1">
          {tabs.map((id) => (
            <button key={id} type="button" role="tab" data-tab={id} aria-selected={tab === id} onClick={() => setTab(id)} className={`min-h-11 min-w-11 rounded-lg px-2 font-semibold ${tab === id ? 'bg-emerald-500 text-zinc-950' : 'border border-zinc-700 text-zinc-300'}`}>
              {t(TABS[id])}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar venta" className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      {(error || failure) && <p role="alert" className="pt-2 text-red-400">{error || failure}</p>}
      {!services && !error && <p className="pt-2 text-zinc-400">Cargando…</p>}
      {services && (
        <div className="space-y-2 pt-2">
          {(tab === 'ficha' || tab === 'agendar' || tab === 'pedido') && (
            <label className="block">{t('{Servicio}')}
              <select name="servicio" value={service?.id ?? ''} onChange={(e) => setServiceId(Number(e.target.value))} className={FIELD}>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name} · {money(s.price)}</option>)}
              </select>
            </label>
          )}
          {tab === 'ficha' && <button type="button" disabled={!service} onClick={() => void sendCard()} className={PRIMARY}>Escribir ficha</button>}
          {tab === 'horas' && (days.length
            ? <button type="button" onClick={() => onInsert(freeHours(days))} className={PRIMARY}>Escribir horas libres</button>
            : <p className="text-zinc-400">No quedan horas libres en la agenda.</p>)}
          {(tab === 'agendar' || tab === 'pedido' || tab === 'cobro') && (
            <Acciones tab={tab} clientId={clientId} onSaveClient={onSaveClient} service={service} days={days} onDone={onInsert} />
          )}
        </div>
      )}
    </section>
  );
}
