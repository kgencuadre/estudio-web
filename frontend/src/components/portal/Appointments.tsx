import { t } from '../../lib/terms';
import type { PortalAppointment } from './api';
import { longDate, todayIso } from './format';

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function Item({ appointment }: { appointment: PortalAppointment }) {
  const details = [appointment.package_name, appointment.location].filter(Boolean).join(' · ');
  return (
    <li className="flex flex-col gap-1 rounded-ui border border-ui-border bg-ui-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold break-words">{appointment.title}</h3>
        <span className="rounded-full bg-ui-surface-2 px-3 py-1 text-xs font-medium">{capitalize(appointment.status)}</span>
      </div>
      <p className="text-sm">{capitalize(longDate(appointment.date))}{appointment.time && ` · ${appointment.time}`}</p>
      {details && <p className="text-sm text-ui-muted break-words">{details}</p>}
    </li>
  );
}

function Group({ title, items }: { title: string; items: PortalAppointment[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-ui-display text-(length:--ui-text-xl)">{title}</h2>
      <ul className="grid gap-3 md:grid-cols-2">{items.map((item) => <Item key={item.id} appointment={item} />)}</ul>
    </div>
  );
}

export function Appointments({ appointments }: { appointments: PortalAppointment[] }) {
  const today = todayIso();
  const upcoming = appointments.filter((item) => item.date >= today);
  const past = appointments.filter((item) => item.date < today).reverse();
  return (
    <>
      <Group title={t('{Próximos|Próximas:cita} {citas}')} items={upcoming} />
      <Group title={t('{Citas} anteriores')} items={past} />
      {appointments.length === 0 && <p className="text-sm text-ui-muted">{t('No tienes {citas} {agendados|agendadas:cita}.')}</p>}
    </>
  );
}
