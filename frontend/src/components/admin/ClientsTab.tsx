import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  MessageSquare,
  Pencil,
  Phone,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Client } from '../../types';
import { apiFetch } from '../../api';

interface ClientsTabProps {
  clients: Client[];
  selectedClient: Client | null;
  onSelectClient: (client: Client) => void;
  onNewClient: () => void;
  onEditClient: (client: Client) => void;
  onDeleteClient: (clientId: number) => Promise<void>;
  copiedSlug: string;
  onCopyGalleryLink: (slug: string) => void;
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function toWhatsappUrl(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

export function ClientsTab({
  clients,
  selectedClient,
  onSelectClient,
  onNewClient,
  onEditClient,
  onDeleteClient,
  copiedSlug,
  onCopyGalleryLink,
}: ClientsTabProps) {
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [portalEmail, setPortalEmail] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [portalEnabled, setPortalEnabled] = useState(false);
  const [portalMessage, setPortalMessage] = useState('');
  const [portalBusy, setPortalBusy] = useState(false);
  const [expandedClientId, setExpandedClientId] = useState<number | null>(selectedClient?.id ?? null);
  useEffect(() => {
    setExpandedClientId(selectedClient?.id ?? null);
    setPortalMessage(''); setPortalPassword(''); setPortalEnabled(false); setPortalEmail('');
    if (!selectedClient) return;
    apiFetch<{enabled:boolean;email:string}>(`/api/admin/clients/${selectedClient.id}/portal-account`,{},true)
      .then(v => {setPortalEnabled(v.enabled);setPortalEmail(v.email);}).catch(()=>{});
  }, [selectedClient?.id]);
  const savePortalAccount = async () => {
    if (!selectedClient) return;
    setPortalBusy(true); setPortalMessage('');
    try {
      const data=await apiFetch<{email:string}>(`/api/admin/clients/${selectedClient.id}/portal-account`,{method:'PUT',body:JSON.stringify({email:portalEmail,password:portalPassword})},true);
      setPortalEnabled(true);setPortalEmail(data.email);setPortalPassword('');setPortalMessage('Cuenta guardada. Acceso del cliente: /cliente');
    } catch(e) {setPortalMessage(e instanceof Error?e.message:'No se pudo guardar la cuenta');}
    finally {setPortalBusy(false);}
  };

  const availableTags = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of clients) {
      const label = (c.tag_label || 'Cliente').trim();
      if (!map.has(label)) map.set(label, c.color_tag || '#3b82f6');
    }
    return Array.from(map.entries()).map(([label, color]) => ({ label, color }));
  }, [clients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (tagFilter !== 'ALL' && (c.tag_label || 'Cliente').trim() !== tagFilter) return false;
      if (!q) return true;
      const hay = `${c.name} ${c.phone} ${c.email} ${c.package_name} ${c.tag_label} ${c.notes}`.toLowerCase();
      return hay.includes(q);
    });
  }, [clients, search, tagFilter]);

  return (
    <div className="space-y-4">
      {/* Toolbar: Search + Tag Filters + New Client */}
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente por nombre, teléfono, paquete o nota..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pr-8 pl-9 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onNewClient}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
          >
            <UserPlus className="h-4 w-4" /> Nuevo Cliente
          </button>
        </div>

        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setTagFilter('ALL')}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                tagFilter === 'ALL' ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              Todos ({clients.length})
            </button>
            {availableTags.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => setTagFilter(t.label)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  tagFilter === t.label
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Client cards with expandable details */}
      <div className="space-y-2.5">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 py-14 text-center text-sm text-zinc-500">
              <Users className="mx-auto mb-2 h-8 w-8 text-zinc-600" />
              {clients.length === 0 ? 'Aún no tienes clientes registrados.' : 'Ningún cliente coincide con el filtro.'}
            </div>
          ) : (
            filtered.map((c) => {
              const active = selectedClient?.id === c.id;
              return (
                <details
                  key={c.id}
                  open={expandedClientId === c.id}
                  onToggle={(event) => {
                    const isOpen = event.currentTarget.open;
                    if (isOpen) {
                      setExpandedClientId(c.id);
                      onSelectClient(c);
                    } else if (expandedClientId === c.id) {
                      setExpandedClientId(null);
                    }
                  }}
                  className={`rounded-2xl border p-4 transition ${
                    active
                      ? 'border-amber-400 bg-zinc-900 shadow-lg shadow-amber-400/5'
                      : 'border-zinc-800/90 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900/80'
                  }`}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                        style={{ backgroundColor: c.color_tag || '#3b82f6' }}
                      >
                        {getInitials(c.name) || 'CL'}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-white">{c.name}</h3>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                            style={{ backgroundColor: c.color_tag || '#3b82f6' }}
                          >
                            {c.tag_label || 'Cliente'}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-400">
                          {c.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {c.phone}
                            </span>
                          )}
                          {c.package_name && <span className="truncate">{c.package_name}</span>}
                          {c.session_date && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> {c.session_date}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-emerald-400">
                        ${Math.round(c.amount_paid || 0).toLocaleString('es-CL')}
                        {(c.total_amount || 0) > 0 && (
                          <span className="text-xs font-normal text-zinc-400">
                            {' '}
                            / ${Math.round(c.total_amount || 0).toLocaleString('es-CL')}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        {c.galleries.length} gal. • {c.conversations.length} chat
                      </p>
                    </div>
                  </summary>
                  {active && <div className="mt-4 space-y-5 border-t border-zinc-800 pt-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950 p-3 text-xs sm:min-w-72">
                        <div><span className="text-[11px] text-zinc-500">Paquete</span><p className="mt-0.5 truncate font-medium text-white">{c.package_name || '—'}</p></div>
                        <div><span className="text-[11px] text-zinc-500">Pagado</span><p className="mt-0.5 font-bold text-emerald-400">${c.amount_paid.toLocaleString()}</p></div>
                        <div><span className="text-[11px] text-zinc-500">Sesión</span><p className="mt-0.5 font-medium text-white">{c.session_date || '—'}</p></div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {c.phone && <a href={toWhatsappUrl(c.phone) || undefined} target="_blank" rel="noreferrer" title="Abrir chat en WhatsApp" className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25">WhatsApp</a>}
                        <button type="button" onClick={() => onEditClient(c)} title="Editar cliente" className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-amber-300"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => onDeleteClient(c.id)} title="Eliminar cliente" className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </div>
                    {c.notes && <div className="rounded-xl border border-zinc-800/80 bg-zinc-950 p-3 text-xs text-zinc-300"><p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Notas</p><p className="whitespace-pre-wrap">{c.notes}</p></div>}
                    <section className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                      <h4 className="text-xs font-semibold text-white">Acceso privado del cliente</h4><p className="text-[11px] text-zinc-400">Inicia sesión en /cliente para ver sus galerías asignadas.</p>
                      <input type="email" autoComplete="email" value={portalEmail} onChange={e=>setPortalEmail(e.target.value)} placeholder="Correo de acceso" className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" />
                      <input type="password" autoComplete="new-password" value={portalPassword} onChange={e=>setPortalPassword(e.target.value)} placeholder={portalEnabled?'Nueva contraseña (opcional)':'Contraseña inicial (mínimo 8 caracteres)'} className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" />
                      <div className="flex gap-2"><button type="button" onClick={savePortalAccount} disabled={portalBusy} className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-semibold text-zinc-950">{portalBusy?'Guardando…':portalEnabled?'Guardar acceso':'Crear acceso'}</button>{portalEnabled&&<button type="button" onClick={async()=>{await apiFetch(`/api/admin/clients/${c.id}/portal-account`,{method:'DELETE'},true);setPortalEnabled(false);setPortalEmail('');setPortalMessage('Acceso eliminado')}} className="rounded-lg border border-red-800 px-3 py-2 text-xs text-red-300">Eliminar acceso</button>}</div>
                      {portalMessage&&<p role="status" className="text-xs text-zinc-300">{portalMessage}</p>}
                    </section>
                    <section><p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400"><ImageIcon className="h-3.5 w-3.5" /> Galerías ({c.galleries.length})</p>{c.galleries.length === 0 ? <p className="text-xs text-zinc-500">Sin galería asignada aún.</p> : <div className="space-y-1.5">{c.galleries.map((g) => <div key={g.id} className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950 px-3 py-2 text-xs"><span className="truncate font-medium text-zinc-200">{g.title}</span><div className="flex shrink-0 items-center gap-1.5"><button type="button" onClick={() => onCopyGalleryLink(g.slug)} className="rounded-lg bg-zinc-800 p-1.5 text-zinc-200 hover:bg-zinc-700" title="Copiar enlace">{copiedSlug === g.slug ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}</button><a href={`/cliente/galeria/${g.slug}`} target="_blank" rel="noreferrer" className="rounded-lg bg-amber-400/20 p-1.5 text-amber-300 hover:bg-amber-400/30" title="Abrir galería"><ExternalLink className="h-3.5 w-3.5" /></a></div></div>)}</div>}</section>
                    <section><p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400"><MessageSquare className="h-3.5 w-3.5" /> Conversaciones ({c.conversations.length})</p>{c.conversations.length === 0 ? <p className="text-xs text-zinc-500">No hay chats vinculados a este teléfono.</p> : <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">{c.conversations.map((conv) => <div key={conv.id} className="rounded-xl border border-zinc-800/80 bg-zinc-950 p-3 text-xs"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-amber-400">Canal: {conv.channel}</p><div className="space-y-1.5">{conv.messages.map((m) => <div key={m.id} className={`rounded-lg px-2.5 py-1.5 ${m.role === 'user' ? 'bg-zinc-900 text-zinc-200' : 'bg-emerald-500/10 text-emerald-300'}`}><span className="font-semibold">{m.role === 'user' ? 'Cliente: ' : 'Bot: '}</span>{m.content}</div>)}</div></div>)}</div>}</section>
                  </div>}
                </details>
              );
            })
          )}
        </div>
    </div>
  );
}
