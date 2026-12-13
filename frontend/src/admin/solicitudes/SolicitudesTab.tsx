import { useState } from 'react';
import type { Booking } from '../../types';
import { longDate } from '../../components/portal/format';
import { Buscador } from '../clientes/Buscador';
import { Contacto } from '../clientes/Contacto';
import { t } from '../../lib/terms';

interface SolicitudesTabProps {
  bookings: Booking[];
  onConvertBooking: (bookingId: number) => Promise<void>;
}

function Solicitud({ booking: b, onConvert }: { booking: Booking; onConvert: () => void }) {
  const fecha = b.preferred_date ? `${longDate(b.preferred_date)} ${b.preferred_time}`.trim() : 'Sin fecha';
  return (
    <article aria-label={b.name} className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-white">{b.name}</h3>
        <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-xs font-medium text-amber-300">{b.status}</span>
      </div>
      <p className="text-sm text-zinc-300">{b.package_name || t('{Servicio} por definir')} · {fecha}</p>
      <p className="break-all text-xs text-zinc-400">{[b.phone, b.email].filter(Boolean).join(' · ')}</p>
      {b.message && <p className="text-sm text-zinc-300">"{b.message}"</p>}
      <div className="flex flex-wrap gap-2">
        <Contacto nombre={b.name} telefono={b.phone} />
        {b.client_id
          ? <span className="flex min-h-11 items-center text-sm font-medium text-emerald-400">{t('✓ Convertida en {cliente}')}</span>
          : (
            <button type="button" onClick={onConvert} className="min-h-11 w-full rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 sm:ml-auto sm:w-auto">
              {t('Convertir en {cliente}')}
            </button>
          )}
      </div>
    </article>
  );
}

/** Lo que llega por el formulario de la web. */
export function SolicitudesTab({ bookings, onConvertBooking }: SolicitudesTabProps) {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const visibles = bookings.filter((b) => `${b.name} ${b.phone} ${b.email} ${b.package_name} ${b.message}`.toLowerCase().includes(q));
  return (
    <div className="space-y-3">
      <div className="flex"><Buscador etiqueta="Buscar solicitud" valor={search} onChange={setSearch} /></div>
      {visibles.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-800 py-12 text-center text-sm text-zinc-400">
          {bookings.length === 0 ? 'No hay solicitudes del formulario aún.' : 'Ninguna solicitud coincide con la búsqueda.'}
        </p>
      ) : visibles.map((b) => <Solicitud key={b.id} booking={b} onConvert={() => onConvertBooking(b.id)} />)}
    </div>
  );
}
