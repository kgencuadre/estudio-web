import { DatosPropios } from '../CamposPropios';
import { t } from '../../lib/terms';
import { on } from '../../lib/modules';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Check, Copy, ExternalLink, Pencil, Share2, Trash2 } from 'lucide-react';
import { apiFetch } from '../../api';
import type { Appointment, Client } from '../../types';
import { longDate } from '../../components/portal/format';
import { AccesoCliente } from './AccesoCliente';
import { AcuerdosCliente } from './AcuerdosCliente';
import { CuestionariosCliente } from './CuestionariosCliente';
import { Pagos } from './Pagos';

const CANALES = { web: 'Web', whatsapp: 'WhatsApp', instagram: 'Instagram' } as const;
const ICONO = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg';

export interface FichaProps {
  client: Client;
  appointments: Appointment[];
  onEdit: (client: Client) => void;
  onDelete: (clientId: number) => Promise<void>;
  onPaid: () => Promise<void>;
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

function Citas({ appointments }: { appointments: Appointment[] }) {
  return (
    <Parte titulo={t('{Citas}')} vacio={appointments.length ? undefined : t('Sin {citas} {agendados|agendadas:cita}.')}>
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
export function Ficha({ client, appointments, onEdit, onDelete, onPaid, copiedSlug, onCopyGalleryLink }: FichaProps) {
  const [referralCopied, setReferralCopied] = useState(false);
  const citas = appointments
    .filter((a) => a.client_id === client.id)
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

  const copyReferral = async () => {
    try {
      const res = await apiFetch<{ url: string }>(`/api/admin/clients/${client.id}/referral-link`, { method: 'POST' }, true);
      await navigator.clipboard?.writeText(`${window.location.origin}${res.url}`).catch(() => {});
      setReferralCopied(true);
      window.setTimeout(() => setReferralCopied(false), 1800);
    } catch {
      // ignora
    }
  };
  return (
    <div className="mt-3 space-y-3 border-t border-zinc-800 pt-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onEdit(client)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700">
          <Pencil className="h-4 w-4" aria-hidden="true" /> {t('Editar {cliente}')}
        </button>
        <button type="button" onClick={() => void copyReferral()} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700">
          {referralCopied ? <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" /> : <Share2 className="h-4 w-4" aria-hidden="true" />}
          {referralCopied ? 'Enlace de referido copiado' : 'Enlace de referido'}
        </button>
        <button type="button" onClick={() => onDelete(client.id)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-sm text-red-300 hover:bg-red-500/10">
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Eliminar
        </button>
      </div>
      {client.email && <p className="break-all text-sm text-zinc-300">{client.email}</p>}
      <DatosPropios entity="client" values={client.extra} />
      {client.notes && <Parte titulo="Notas"><p className="whitespace-pre-wrap text-zinc-300">{client.notes}</p></Parte>}
      <div className="grid gap-3 md:grid-cols-2">
        <Pagos client={client} onPaid={onPaid} />
        {on('agenda') && <Citas appointments={citas} />}
        <Chats client={client} />
        {on('galerias') && <Galerias client={client} copiedSlug={copiedSlug} onCopyGalleryLink={onCopyGalleryLink} />}
      </div>
      <AcuerdosCliente clientId={client.id} />
      <CuestionariosCliente clientId={client.id} />
      {on('portal') && <AccesoCliente clientId={client.id} />}
    </div>
  );
}
