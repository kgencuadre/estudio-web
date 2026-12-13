import { t } from '../../lib/terms';
import { useEffect, useState } from 'react';
import { ChevronDown, UserPlus, Users } from 'lucide-react';
import type { Client } from '../../types';
import { balance, money } from '../inicio/pendientes';
import { Buscador } from './Buscador';
import { Contacto } from './Contacto';
import { Ficha, type FichaProps } from './Ficha';

const COLOR = '#3b82f6';
const TODOS = '';

interface ClientesTabProps extends Omit<FichaProps, 'client'> {
  clients: Client[];
  selectedClient: Client | null;
  onSelectClient: (client: Client) => void;
  onNewClient: () => void;
}

const etiqueta = (c: Client) => (c.tag_label || t('{Cliente}')).trim();
const iniciales = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('');

function Tarjeta({ client: c, abierta, onToggle, ...ficha }: FichaProps & { abierta: boolean; onToggle: () => void }) {
  const saldo = balance(c);
  return (
    <article aria-label={c.name} className={`rounded-2xl border p-3 ${abierta ? 'border-amber-400 bg-zinc-900' : 'border-zinc-800 bg-zinc-900/60'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onToggle} aria-expanded={abierta} aria-label={`Ver ficha de ${c.name}`} className="flex min-h-11 min-w-0 flex-[1_1_16rem] items-center gap-3 text-left">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white" style={{ backgroundColor: c.color_tag || COLOR }}>
            {iniciales(c.name) || 'CL'}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-white">{c.name}</span>
            <span className="block truncate text-xs text-zinc-400">{[etiqueta(c), c.phone, c.package_name].filter(Boolean).join(' · ')}</span>
            <span className={`block text-xs ${saldo > 0 ? 'text-amber-300' : 'text-emerald-400'}`}>{saldo > 0 ? `Debe ${money(saldo)}` : `Pagado ${money(c.amount_paid || 0)}`}</span>
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-400 ${abierta ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <div className="flex w-full gap-2 sm:w-auto">
          <Contacto nombre={c.name} telefono={c.phone} />
        </div>
      </div>
      {abierta && <Ficha client={c} {...ficha} />}
    </article>
  );
}

/** Lista de clientes con búsqueda y ficha desplegable. */
export function ClientesTab({ clients, selectedClient, onSelectClient, onNewClient, ...ficha }: ClientesTabProps) {
  const [search, setSearch] = useState('');
  const [filtro, setFiltro] = useState(TODOS);
  const [abierta, setAbierta] = useState<number | null>(selectedClient?.id ?? null);
  useEffect(() => setAbierta(selectedClient?.id ?? null), [selectedClient?.id]);

  const etiquetas = [...new Set(clients.map(etiqueta))];
  const q = search.trim().toLowerCase();
  const visibles = clients.filter((c) => (
    (filtro === TODOS || etiqueta(c) === filtro)
    && `${c.name} ${c.phone} ${c.email} ${c.package_name} ${c.tag_label} ${c.notes}`.toLowerCase().includes(q)
  ));
  const toggle = (client: Client) => {
    if (abierta === client.id) return setAbierta(null);
    setAbierta(client.id);
    onSelectClient(client);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Buscador etiqueta={t('Buscar {cliente}')} valor={search} onChange={setSearch} />
        <button type="button" onClick={onNewClient} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950 hover:bg-amber-300">
          <UserPlus className="h-4 w-4" aria-hidden="true" /> {t('{Nuevo|Nueva:cliente} {cliente}')}
        </button>
      </div>
      {etiquetas.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {[TODOS, ...etiquetas].map((t) => (
            <button key={t} type="button" onClick={() => setFiltro(t)} aria-pressed={filtro === t}
              className={`min-h-11 min-w-11 rounded-lg px-3 text-xs font-medium ${filtro === t ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'}`}>
              {t === TODOS ? `Todos (${clients.length})` : t}
            </button>
          ))}
        </div>
      )}
      {visibles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 py-14 text-center text-sm text-zinc-400">
          <Users className="mx-auto mb-2 h-8 w-8 text-zinc-600" aria-hidden="true" />
          {clients.length === 0 ? t('Aún no tienes {clientes} {registrados|registradas:cliente}.') : t('{Ningún|Ninguna:cliente} {cliente} coincide con la búsqueda.')}
        </div>
      ) : visibles.map((c) => (
        <Tarjeta key={c.id} client={c} abierta={abierta === c.id} onToggle={() => toggle(c)} {...ficha} />
      ))}
    </div>
  );
}
