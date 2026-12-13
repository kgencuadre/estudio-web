import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import type { Appointment, Client } from '../../types';
import { longDate } from '../../components/portal/format';
import { balance, money } from '../inicio/pendientes';
import { AccesoCliente } from './AccesoCliente';

const CANALES = { web: 'Web', whatsapp: 'WhatsApp', instagram: 'Instagram' } as const;
const ICONO = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg';

export interface FichaProps {
  client: Client;
  appointments: Appointment[];
  onEdit: (client: Client) => void;
  onDelete: (clientId: number) => Promise<void>;
  copiedSlug: string;
  onCopyGalleryLink: (slug: string) => void;
}

function Parte({ titulo, vacio, children }: { titulo: string; vacio?: string; children?: ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-sm">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">{titulo}</h4>
      {vacio ? <p className="text-xs text-zinc-400">{vacio}</p> : children}
    </section>
  );
}

function Pagos({ client }: { client: Client }) {
  const cifras = [
    ['Total', money(client.total_amount || 0), 'text-white'],
    ['Pagado', money(client.amount_paid || 0), 'text-emerald-400'],
    ['Saldo', money(balance(client)), balance(client) > 0 ? 'text-amber-300' : 'text-white'],
  ];
  return (
    <Parte titulo="Pagos">
      <p className="text-zinc-300">{client.package_name || 'Sin paquete'}</p>
      <dl className="grid grid-cols-3 gap-2">
        {cifras.map(([nombre, valor, color]) => (
          <div key={nombre}>
            <dt className="text-xs text-zinc-400">{nombre}</dt>
            <dd className={`font-bold ${color}`}>{valor}</dd>
          </div>
        ))}
      </dl>
    </Parte>
  );
}

function Citas({ appointments }: { appointments: Appointment[] }) {
  return (
    <Parte titulo="Citas" vacio={appointments.length ? undefined : 'Sin citas agendadas.'}>
      <ul className="space-y-2">
        {appointments.map((a) => (
          <li key={a.id}>
            <p className="font-medium text-white">{a.title}</p>
            <p className="text-xs text-zinc-400">{longDate(a.date)} · {a.time} · {a.status}</p>
          </li>
        ))}
      </ul>
    </Parte>
  );
}

function Chats({ client }: { client: Client }) {
  const navigate = useNavigate();
  return (
    <Parte titulo="Chats" vacio={client.conversations.length ? undefined : 'No hay chats vinculados a este teléfono.'}>
      <ul className="space-y-2">
        {client.conversations.map((chat) => (
          <li key={chat.id} className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-white">{CANALES[chat.channel]}</p>
              <p className="truncate text-xs text-zinc-400">{chat.messages.at(-1)?.content || 'Sin mensajes'}</p>
            </div>
            <button type="button" onClick={() => navigate(`/admin?conversation=${chat.id}`)} aria-label={`Abrir chat de ${CANALES[chat.channel]}`} className="min-h-11 shrink-0 rounded-lg bg-zinc-800 px-3 font-semibold text-zinc-100 hover:bg-zinc-700">
              Abrir chat
            </button>
          </li>
        ))}
      </ul>
    </Parte>
  );
}

function Galerias({ client, copiedSlug, onCopyGalleryLink }: Pick<FichaProps, 'client' | 'copiedSlug' | 'onCopyGalleryLink'>) {
  return (
    <Parte titulo="Galerías" vacio={client.galleries.length ? undefined : 'Sin galería asignada aún.'}>
      <ul className="space-y-2">
        {client.galleries.map((g) => (
          <li key={g.id} className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate font-medium text-zinc-100">{g.title}</span>
            <button type="button" onClick={() => onCopyGalleryLink(g.slug)} aria-label={`Copiar enlace de ${g.title}`} className={`${ICONO} bg-zinc-800 text-zinc-100 hover:bg-zinc-700`}>
              {copiedSlug === g.slug ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            </button>
            <a href={`/cliente/galeria/${g.slug}`} target="_blank" rel="noreferrer" aria-label={`Abrir ${g.title}`} className={`${ICONO} bg-amber-400/20 text-amber-300 hover:bg-amber-400/30`}>
              <ExternalLink className="h-4 w-4" />
            </a>
          </li>
        ))}
      </ul>
    </Parte>
  );
}

/** Historia completa de un cliente. */
export function Ficha({ client, appointments, onEdit, onDelete, copiedSlug, onCopyGalleryLink }: FichaProps) {
  const citas = appointments
    .filter((a) => a.client_id === client.id)
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  return (
    <div className="mt-3 space-y-3 border-t border-zinc-800 pt-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onEdit(client)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700">
          <Pencil className="h-4 w-4" aria-hidden="true" /> Editar cliente
        </button>
        <button type="button" onClick={() => onDelete(client.id)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-sm text-red-300 hover:bg-red-500/10">
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Eliminar
        </button>
      </div>
      {client.email && <p className="break-all text-sm text-zinc-300">{client.email}</p>}
      {client.notes && <Parte titulo="Notas"><p className="whitespace-pre-wrap text-zinc-300">{client.notes}</p></Parte>}
      <div className="grid gap-3 md:grid-cols-2">
        <Pagos client={client} />
        <Citas appointments={citas} />
        <Chats client={client} />
        <Galerias client={client} copiedSlug={copiedSlug} onCopyGalleryLink={onCopyGalleryLink} />
      </div>
      <AccesoCliente clientId={client.id} />
    </div>
  );
}
