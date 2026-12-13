import { ArrowRight, DollarSign, Image, Inbox, MessageSquare, Users, Workflow } from 'lucide-react';
import type { Appointment, AutomationRun, Booking, Client, Conversation, Gallery } from '../../types';

type DashboardSection = 'bookings' | 'chats' | 'clients' | 'agenda' | 'galleries' | 'automations';

interface DashboardTabProps {
  clients: Client[];
  bookings: Booking[];
  conversations: Conversation[];
  appointments: Appointment[];
  galleries: Gallery[];
  automationRuns: AutomationRun[];
  stats: { clients_count: number; total_revenue: number; galleries_count: number; bookings_new_count: number; conversations_count: number } | null;
  studioName: string;
  onNavigate: (section: DashboardSection) => void;
}

export function DashboardTab({ clients, bookings, conversations, appointments, galleries, automationRuns, stats, studioName, onNavigate }: DashboardTabProps) {
  const pending = bookings.filter((booking) => booking.status === 'nuevo');
  const humanChats = conversations.filter((conversation) => conversation.ai_paused && !conversation.is_archived);
  const cards = [
    { label: 'Solicitudes nuevas', value: stats?.bookings_new_count ?? pending.length, icon: Inbox, section: 'bookings' as const, tone: 'text-amber-300 bg-amber-400/10' },
    { label: 'Conversaciones', value: stats?.conversations_count ?? conversations.length, icon: MessageSquare, section: 'chats' as const, tone: 'text-sky-300 bg-sky-400/10' },
    { label: 'Clientes', value: stats?.clients_count ?? clients.length, icon: Users, section: 'clients' as const, tone: 'text-emerald-300 bg-emerald-400/10' },
    { label: 'Galerías', value: stats?.galleries_count ?? galleries.length, icon: Image, section: 'galleries' as const, tone: 'text-violet-300 bg-violet-400/10' },
    { label: 'Ingresos registrados', value: `$${(stats?.total_revenue ?? 0).toLocaleString('es-CL')}`, icon: DollarSign, section: 'clients' as const, tone: 'text-emerald-300 bg-emerald-400/10' },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-amber-950/30 p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-300">Panel de control</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Hola, {studioName}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">Aquí tienes el resumen de tu estudio y lo que requiere atención.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button onClick={() => onNavigate('bookings')} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950 hover:bg-amber-300">Ver solicitudes <ArrowRight className="h-4 w-4" /></button>
          <button onClick={() => onNavigate('chats')} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950/60 px-4 text-sm font-medium text-zinc-200 hover:bg-zinc-800">Abrir bandeja</button>
        </div>
      </section>

      <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
        {cards.map(({ label, value, icon: Icon, section, tone }) => (
          <button key={label} onClick={() => onNavigate(section)} className="group min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 text-left transition hover:border-zinc-700 hover:bg-zinc-900 sm:p-5">
            <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
            <span className="mt-4 block text-2xl font-bold tabular-nums text-white">{value}</span>
            <span className="mt-1 block text-xs text-zinc-400">{label}</span>
          </button>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-white">Requieren atención</h3><p className="mt-1 text-xs text-zinc-500">Pendientes para revisar</p></div><Inbox className="h-5 w-5 text-amber-300" /></div>
          <div className="space-y-2">
            <button onClick={() => onNavigate('bookings')} className="flex min-h-12 w-full items-center justify-between rounded-xl bg-zinc-950 px-3 text-left text-sm"><span className="text-zinc-300">Solicitudes nuevas</span><span className="font-semibold text-amber-300">{pending.length}</span></button>
            <button onClick={() => onNavigate('chats')} className="flex min-h-12 w-full items-center justify-between rounded-xl bg-zinc-950 px-3 text-left text-sm"><span className="text-zinc-300">Chats esperando a una persona</span><span className="font-semibold text-sky-300">{humanChats.length}</span></button>
            <button onClick={() => onNavigate('agenda')} className="flex min-h-12 w-full items-center justify-between rounded-xl bg-zinc-950 px-3 text-left text-sm"><span className="text-zinc-300">Citas en agenda</span><span className="font-semibold text-white">{appointments.length}</span></button>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-white">Actividad reciente</h3><p className="mt-1 text-xs text-zinc-500">Últimos movimientos en el panel</p></div><Workflow className="h-5 w-5 text-emerald-300" /></div>
          {automationRuns.length ? <div className="space-y-2">{automationRuns.slice(0, 3).map((run) => <div key={run.id} className="rounded-xl bg-zinc-950 px-3 py-2.5"><p className="truncate text-sm font-medium text-zinc-200">{run.workflow_name}</p><p className="mt-1 line-clamp-2 text-xs text-zinc-500">{run.summary}</p></div>)}</div> : <p className="rounded-xl bg-zinc-950 px-3 py-4 text-sm text-zinc-500">Aún no hay ejecuciones registradas.</p>}
          <button onClick={() => onNavigate('automations')} className="mt-3 inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200">Ver automatizaciones <ArrowRight className="h-3.5 w-3.5" /></button>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between"><div><h3 className="font-semibold text-white">Últimos mensajes</h3><p className="mt-1 text-xs text-zinc-500">Conversaciones que se actualizaron recientemente</p></div><MessageSquare className="h-5 w-5 text-sky-300" /></div>
        {conversations.length ? <div className="divide-y divide-zinc-800">{[...conversations].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 4).map((conversation) => <button key={conversation.id} onClick={() => onNavigate('chats')} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left"><span className="min-w-0"><span className="block truncate text-sm font-medium text-zinc-200">{conversation.contact_name || conversation.client_name || conversation.channel}</span><span className="block truncate text-xs text-zinc-500">{conversation.messages.at(-1)?.content || 'Conversación iniciada'}</span></span><span className="shrink-0 text-[10px] text-zinc-500">{new Date(conversation.updated_at).toLocaleDateString()}</span></button>)}</div> : <p className="py-5 text-sm text-zinc-500">Todavía no hay conversaciones.</p>}
      </section>
    </div>
  );
}
