import { t } from '../../lib/terms';
import { ArrowRight, DollarSign, Image, MessageSquare, Users, Workflow } from 'lucide-react';
import type { AutomationRun, Gallery } from '../../types';
import { tabOn } from '../menu';
import { Hoy, type HoyProps } from './Hoy';
import { chatName, money } from './pendientes';

type Section = Parameters<HoyProps['onNavigate']>[0] | 'galleries' | 'automations';

interface InicioTabProps extends Omit<HoyProps, 'onNavigate'> {
  galleries: Gallery[];
  automationRuns: AutomationRun[];
  stats: { clients_count: number; total_revenue: number; galleries_count: number; conversations_count: number } | null;
  studioName: string;
  onNavigate: (section: Section) => void;
}

export function InicioTab({ galleries, automationRuns, stats, studioName, ...hoy }: InicioTabProps) {
  const { clients, conversations, onNavigate } = hoy;
  const cards = [
    { label: 'Conversaciones', value: stats?.conversations_count ?? conversations.length, icon: MessageSquare, section: 'chats' as const, tone: 'text-sky-300 bg-sky-400/10' },
    { label: t('{Clientes}'), value: stats?.clients_count ?? clients.length, icon: Users, section: 'clients' as const, tone: 'text-emerald-300 bg-emerald-400/10' },
    { label: 'Galerías', value: stats?.galleries_count ?? galleries.length, icon: Image, section: 'galleries' as const, tone: 'text-violet-300 bg-violet-400/10' },
    { label: 'Ingresos registrados', value: money(stats?.total_revenue ?? 0), icon: DollarSign, section: 'clients' as const, tone: 'text-emerald-300 bg-emerald-400/10' },
  ].filter((card) => tabOn(card.section));

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-white">Hola, {studioName}</h2>
        <p className="mt-1 text-sm text-zinc-400">Esto es lo que toca hacer hoy.</p>
      </div>

      <Hoy {...hoy} />

      <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, section, tone }) => (
          <button key={label} onClick={() => onNavigate(section)} className="group min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 text-left transition hover:border-zinc-700 hover:bg-zinc-900 sm:p-5">
            <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
            <span className="mt-4 block text-2xl font-bold tabular-nums text-white">{value}</span>
            <span className="mt-1 block text-xs text-zinc-400">{label}</span>
          </button>
        ))}
      </section>

      <section>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-white">Actividad reciente</h3><p className="mt-1 text-xs text-zinc-400">Últimos movimientos en el panel</p></div><Workflow className="h-5 w-5 text-emerald-300" /></div>
          {automationRuns.length ? <div className="space-y-2">{automationRuns.slice(0, 3).map((run) => <div key={run.id} className="rounded-xl bg-zinc-950 px-3 py-2.5"><p className="truncate text-sm font-medium text-zinc-200">{run.workflow_name}</p><p className="mt-1 line-clamp-2 text-xs text-zinc-400">{run.summary}</p></div>)}</div> : <p className="rounded-xl bg-zinc-950 px-3 py-4 text-sm text-zinc-400">Aún no hay ejecuciones registradas.</p>}
          <button onClick={() => onNavigate('automations')} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-amber-300 hover:text-amber-200">Ver automatizaciones <ArrowRight className="h-3.5 w-3.5" /></button>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between"><div><h3 className="font-semibold text-white">Últimos mensajes</h3><p className="mt-1 text-xs text-zinc-400">Conversaciones que se actualizaron recientemente</p></div><MessageSquare className="h-5 w-5 text-sky-300" /></div>
        {conversations.length ? <div className="divide-y divide-zinc-800">{[...conversations].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 4).map((conversation) => <button key={conversation.id} onClick={() => onNavigate('chats')} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left"><span className="min-w-0"><span className="block truncate text-sm font-medium text-zinc-200">{chatName(conversation)}</span><span className="block truncate text-xs text-zinc-400">{conversation.messages.at(-1)?.content || 'Conversación iniciada'}</span></span><span className="shrink-0 text-xs text-zinc-400">{new Date(conversation.updated_at).toLocaleDateString()}</span></button>)}</div> : <p className="py-5 text-sm text-zinc-400">Todavía no hay conversaciones.</p>}
      </section>
    </div>
  );
}
