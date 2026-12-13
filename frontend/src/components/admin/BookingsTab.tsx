import type { Booking } from '../../types';

interface BookingsTabProps {
  bookings: Booking[];
  onConvertBooking: (bookingId: number) => Promise<void>;
}

export function BookingsTab({ bookings, onConvertBooking }: BookingsTabProps) {
  return (
    <div className="space-y-3">
      {bookings.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-800 py-12 text-center text-sm text-zinc-500">
          No hay solicitudes del formulario aún.
        </p>
      ) : (
        bookings.map((b) => (
          <div
            key={b.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4"
          >
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-white">{b.name}</h3>
                <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                  {b.status}
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                Tel: {b.phone} • Email: {b.email || '—'} • Paquete: {b.package_name || 'Por definir'} • Fecha:{' '}
                {b.preferred_date ? `${b.preferred_date} ${b.preferred_time}`.trim() : '—'}
              </p>
              {b.message && <p className="mt-1.5 text-xs text-zinc-300">"{b.message}"</p>}
            </div>

            {!b.client_id ? (
              <button
                type="button"
                onClick={() => onConvertBooking(b.id)}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                Convertir a Cliente
              </button>
            ) : (
              <span className="text-xs font-medium text-emerald-400">✓ Convertido a Cliente</span>
            )}
          </div>
        ))
      )}
    </div>
  );
}
