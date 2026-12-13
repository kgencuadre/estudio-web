import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bot,
  Check,
  CheckCheck,
  FlaskConical,
  Bell,
  ExternalLink,
  ImagePlus,
  MessageCircle,
  Pause,
  Pencil,
  Phone,
  Search,
  Send,
  Sparkles,
  Star,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { Conversation } from '../../types';
import { apiFetch } from '../../api';
import { compressChatImage } from '../../utils/chatImage';

interface ChatsTabProps {
  standalone?: boolean;
  fullSpace?: boolean;
  conversations: Conversation[];
  waSim: { phone: string; name: string; message: string };
  setWaSim: React.Dispatch<React.SetStateAction<{ phone: string; name: string; message: string }>>;
  waLoading: boolean;
  onSimulateWhatsApp: (e: React.FormEvent) => Promise<void>;
  igSim: { username: string; message: string };
  setIgSim: React.Dispatch<React.SetStateAction<{ username: string; message: string }>>;
  igLoading: boolean;
  onSimulateInstagram: (e: React.FormEvent) => Promise<void>;
  onToggleAi: (convId: number) => Promise<void>;
  onManualReply: (convId: number, message: string) => Promise<void>;
  onDraftReply: (convId: number) => Promise<string>;
  onRenameConversation: (convId: number, name: string) => Promise<void>;
  onSaveConversationClient: (convId: number, name: string, phone: string) => Promise<void>;
  onToggleArchive: (convId: number) => Promise<void>;
  onToggleStar: (convId: number) => Promise<void>;
  onUpdateLabels: (convId: number, labels: string[]) => Promise<void>;
  onDeleteConversation: (convId: number) => Promise<void>;
}

const PRESET_LABELS: { name: string; badgeClass: string }[] = [
  { name: 'Nuevo lead', badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  { name: 'Cotizando', badgeClass: 'bg-amber-400/20 text-amber-300 border-amber-400/30' },
  { name: 'Pago pendiente', badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  { name: 'Cerrado', badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  { name: 'VIP', badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
  { name: 'Seguimiento', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
];

function getLabelStyle(label: string): string {
  const found = PRESET_LABELS.find((l) => l.name.toLowerCase() === label.toLowerCase());
  return found ? found.badgeClass : 'bg-zinc-800 text-zinc-300 border-zinc-700';
}

function getDisplayName(conv: Conversation): string {
  return conv.client_name || conv.contact_name || conv.phone || `Visitante #${conv.id}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function ChatsTab({
  standalone = false,
  fullSpace = false,
  conversations,
  waSim,
  setWaSim,
  waLoading,
  onSimulateWhatsApp,
  igSim,
  setIgSim,
  igLoading,
  onSimulateInstagram,
  onToggleAi,
  onManualReply,
  onDraftReply,
  onRenameConversation,
  onSaveConversationClient,
  onToggleArchive,
  onToggleStar,
  onUpdateLabels,
  onDeleteConversation,
}: ChatsTabProps) {
  const [selectedId, setSelectedId] = useState<number | null>(() => Number(new URLSearchParams(window.location.search).get('conversation')) || conversations[0]?.id || null);
  const [mobileShowThread, setMobileShowThread] = useState(() => Boolean(new URLSearchParams(window.location.search).get('conversation')));
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<'active' | 'archived' | 'starred' | 'whatsapp' | 'instagram' | 'web' | 'paused'>('active');
  const [labelFilter, setLabelFilter] = useState<string>('');
  const [showSimulator, setShowSimulator] = useState(false);
  const [simChannel, setSimChannel] = useState<'whatsapp' | 'instagram'>('whatsapp');

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [drafting, setDrafting] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [savingClient, setSavingClient] = useState(false);
  const [showLabelMenu, setShowLabelMenu] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const allUsedLabels = useMemo(() => {
    const set = new Set<string>(PRESET_LABELS.map((l) => l.name));
    conversations.forEach((c) => (c.labels || []).forEach((l) => set.add(l)));
    return Array.from(set);
  }, [conversations]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      const archived = Boolean(c.is_archived);
      if (channelFilter === 'archived') {
        if (!archived) return false;
      } else {
        if (archived) return false;
      }
      if (channelFilter === 'starred' && !c.is_starred) return false;
      if (channelFilter === 'whatsapp' && c.channel !== 'whatsapp') return false;
      if (channelFilter === 'instagram' && c.channel !== 'instagram') return false;
      if (channelFilter === 'web' && c.channel !== 'web') return false;
      if (channelFilter === 'paused' && !c.ai_paused) return false;
      if (labelFilter && !(c.labels || []).includes(labelFilter)) return false;

      if (!q) return true;
      const name = getDisplayName(c).toLowerCase();
      const lastMsg = (c.messages[c.messages.length - 1]?.content || '').toLowerCase();
      return name.includes(q) || (c.phone || '').toLowerCase().includes(q) || lastMsg.includes(q);
    });
  }, [conversations, search, channelFilter, labelFilter]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) || filteredConversations[0] || null,
    [conversations, selectedId, filteredConversations]
  );

  useEffect(() => {
    if (!selectedId && conversations[0]) {
      setSelectedId(conversations[0].id);
    }
  }, [conversations, selectedId]);

  useEffect(() => {
    setEditingName(false);
    setShowLabelMenu(false);
    if (activeConv) {
      setNameInput(getDisplayName(activeConv));
    }
  }, [activeConv?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.id, activeConv?.messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await onManualReply(activeConv.id, text);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const enablePush = async () => {
    const iosDevice = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (iosDevice && !standalone) {
      window.alert('Tu iPhone 15 admite notificaciones web, pero solo desde la app instalada. En Safari toca Compartir → Añadir a pantalla de inicio y luego abre KG.Encuadre desde el icono. Requiere iOS 16.4 o posterior y una dirección HTTPS.');
      return;
    }
    if (!window.isSecureContext) {
      window.alert('Las notificaciones necesitan una conexión segura HTTPS. Abre KG.Encuadre desde su dirección HTTPS.');
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      window.alert('Este navegador o versión no expone las APIs de Web Push. En iPhone, usa iOS 16.4 o posterior y abre la app desde el icono de la pantalla de inicio.');
      return;
    }
    setPushBusy(true);
    try {
      const permissionPromise = Notification.requestPermission();
      const permission = await permissionPromise;
      if (permission !== 'granted') throw new Error('No se concedió permiso para notificaciones. Revisa los ajustes del navegador.');
      const cfg = await apiFetch<{ public_key: string }>('/api/admin/push/config', {}, true);
      if (!cfg.public_key) throw new Error('Falta configurar la clave VAPID en el servidor.');
      const registration = await navigator.serviceWorker.register('/service-worker.js');
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(cfg.public_key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) });
      await apiFetch('/api/admin/push/subscriptions', { method: 'POST', body: JSON.stringify(subscription.toJSON()) }, true);
      setPushEnabled(true);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'No se pudieron activar las notificaciones.');
    } finally { setPushBusy(false); }
  };

  const disablePush = async () => {
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await apiFetch('/api/admin/push/subscriptions', { method: 'DELETE', body: JSON.stringify(subscription.toJSON()) }, true);
        await subscription.unsubscribe();
      }
      setPushEnabled(false);
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo desactivar.'); }
    finally { setPushBusy(false); }
  };

  useEffect(() => {
    navigator.serviceWorker?.getRegistration('/').then((reg) => reg?.pushManager.getSubscription().then((sub) => setPushEnabled(Boolean(sub))));
  }, []);

  const sendImage = async (file?: File) => {
    if (!activeConv || !file || activeConv.channel !== 'web') return;
    setImageBusy(true);
    try {
      const form = new FormData();
      form.append('image', await compressChatImage(file));
      await apiFetch(`/api/admin/conversations/${activeConv.id}/reply-image`, { method: 'POST', body: form }, true);
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo enviar la imagen.'); }
    finally { setImageBusy(false); if (imageInputRef.current) imageInputRef.current.value = ''; }
  };

  const handleSaveRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !nameInput.trim()) return;
    await onRenameConversation(activeConv.id, nameInput.trim());
    setEditingName(false);
  };

  const handleSaveToDb = async () => {
    if (!activeConv || savingClient) return;
    setSavingClient(true);
    try {
      const currentName = getDisplayName(activeConv);
      await onSaveConversationClient(activeConv.id, currentName, activeConv.phone || '');
    } finally {
      setSavingClient(false);
    }
  };

  const toggleLabelOnActive = async (label: string) => {
    if (!activeConv) return;
    const current = activeConv.labels || [];
    const next = current.includes(label) ? current.filter((l) => l !== label) : [...current, label];
    await onUpdateLabels(activeConv.id, next);
  };

  const addCustomLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !customLabel.trim()) return;
    const lbl = customLabel.trim();
    const current = activeConv.labels || [];
    if (!current.includes(lbl)) {
      await onUpdateLabels(activeConv.id, [...current, lbl]);
    }
    setCustomLabel('');
  };

  return (
    <div className={`flex ${standalone || fullSpace ? 'h-full w-full' : 'h-[calc(100dvh-5.75rem)]'} min-h-0 flex-col overflow-hidden bg-zinc-950 ${standalone || fullSpace ? 'md:flex-row' : 'rounded-2xl border border-zinc-800 shadow-2xl md:flex-row'}`}>
      {/* LEFT SIDEBAR: CONVERSATIONS LIST */}
      <aside
        className={`w-full shrink-0 flex-col border-b border-zinc-800 bg-zinc-900/80 md:flex md:w-72 md:border-r md:border-b-0 lg:w-80 ${
          mobileShowThread ? 'hidden' : 'flex flex-1 md:flex-none'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Chats</h3>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400" title="Se actualiza automáticamente cada 3 segundos">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" /> En vivo
            </span>
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
              {filteredConversations.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
          {!standalone && <a href="/admin-chat" target="_blank" rel="noopener noreferrer" aria-label="Abrir bandeja en una pestaña aparte" title="Abrir bandeja independiente" className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2 py-1 text-[11px] font-semibold text-zinc-300 hover:bg-zinc-800"><ExternalLink className="h-3 w-3" /><span className="hidden sm:inline">Abrir aparte</span></a>}
          <button type="button" disabled={pushBusy} onClick={() => pushEnabled ? void disablePush() : void enablePush()} title="Avisarme de mensajes nuevos" className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${pushEnabled ? 'bg-emerald-500/15 text-emerald-300' : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'}`}>
            <Bell className="h-3 w-3" /> {pushBusy ? '...' : pushEnabled ? 'Avisos activos' : 'Activar avisos'}
          </button>
          <button
            type="button"
            onClick={() => setShowSimulator((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
              showSimulator
                ? 'bg-emerald-500 text-zinc-950'
                : 'border border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <FlaskConical className="h-3 w-3" /> Simulador
          </button>
          </div>
        </div>

        {/* Collapsible WhatsApp & Instagram Simulator */}
        {showSimulator && (
          <div className="space-y-2 border-b border-zinc-800 bg-zinc-950/90 p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setSimChannel('whatsapp')}
                  className={`rounded-md px-2 py-0.5 ${
                    simChannel === 'whatsapp' ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400'
                  }`}
                >
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => setSimChannel('instagram')}
                  className={`rounded-md px-2 py-0.5 ${
                    simChannel === 'instagram' ? 'bg-pink-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400'
                  }`}
                >
                  Instagram DM
                </button>
              </div>
              <button type="button" onClick={() => setShowSimulator(false)} className="text-zinc-500 hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {simChannel === 'whatsapp' ? (
              <form onSubmit={onSimulateWhatsApp} className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={waSim.phone}
                    onChange={(e) => setWaSim({ ...waSim, phone: e.target.value })}
                    placeholder="Teléfono (+569...)"
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={waSim.name}
                    onChange={(e) => setWaSim({ ...waSim, name: e.target.value })}
                    placeholder="Nombre"
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
                  />
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={waSim.message}
                    onChange={(e) => setWaSim({ ...waSim, message: e.target.value })}
                    placeholder="Mensaje de WhatsApp..."
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={waLoading}
                    className="rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {waLoading ? '...' : 'Enviar'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={onSimulateInstagram} className="space-y-2">
                <input
                  type="text"
                  value={igSim.username}
                  onChange={(e) => setIgSim({ ...igSim, username: e.target.value })}
                  placeholder="Usuario (@cliente_ig)"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={igSim.message}
                    onChange={(e) => setIgSim({ ...igSim, message: e.target.value })}
                    placeholder="DM de Instagram..."
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={igLoading}
                    className="rounded-lg bg-pink-500 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-pink-400 disabled:opacity-50"
                  >
                    {igLoading ? '...' : 'Enviar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Search & Filters */}
        <div className="space-y-2 border-b border-zinc-800 p-2.5">
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar chat o teléfono..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-1.5 pr-2.5 pl-8 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <select
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value)}
              className="max-w-[110px] rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300"
              title="Filtrar por etiqueta"
            >
              <option value="">Etiqueta</option>
              {allUsedLabels.map((lbl) => (
                <option key={lbl} value={lbl}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-1 text-[10px]">
            {(
              [
                ['active', 'Activos'],
                ['starred', '★ Destacados'],
                ['whatsapp', 'WhatsApp'],
                ['instagram', 'Instagram'],
                ['web', 'Web'],
                ['paused', 'Humano'],
                ['archived', 'Archivados'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setChannelFilter(key)}
                className={`rounded-lg px-2 py-1 font-medium transition ${
                  channelFilter === key
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation List */}
        <div className="flex-1 divide-y divide-zinc-800/60 overflow-y-auto">
          {filteredConversations.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-500">No hay chats en esta vista.</p>
          ) : (
            filteredConversations.map((conv) => {
              const displayName = getDisplayName(conv);
              const lastMsg = conv.messages[conv.messages.length - 1];
              const isSelected = activeConv?.id === conv.id;
              return (
                <div
                  key={conv.id}
                  onClick={() => {
                    setSelectedId(conv.id);
                    setMobileShowThread(true);
                  }}
                  className={`flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition ${
                    isSelected ? 'bg-zinc-800/90' : 'hover:bg-zinc-800/40'
                  }`}
                >
                  <div className="relative shrink-0">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold ${
                        conv.channel === 'whatsapp'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : conv.channel === 'instagram'
                          ? 'bg-pink-500/20 text-pink-300'
                          : 'bg-amber-400/20 text-amber-300'
                      }`}
                    >
                      {getInitials(displayName)}
                    </div>
                    <span
                      className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-zinc-900 ${
                        conv.channel === 'whatsapp'
                          ? 'bg-emerald-500'
                          : conv.channel === 'instagram'
                          ? 'bg-pink-500'
                          : 'bg-amber-400'
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-xs font-semibold text-white">{displayName}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleStar(conv.id);
                          }}
                          className="rounded p-0.5 hover:bg-zinc-700/60"
                          title={conv.is_starred ? 'Quitar estrella' : 'Destacar y exportar chat'}
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              conv.is_starred ? 'fill-amber-400 text-amber-400' : 'text-zinc-600 hover:text-amber-300'
                            }`}
                          />
                        </button>
                        <span className="text-[10px] text-zinc-500">
                          {lastMsg ? formatTime(lastMsg.created_at) : formatTime(conv.updated_at)}
                        </span>
                      </div>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                      {lastMsg ? `${lastMsg.role === 'assistant' ? 'Tú: ' : ''}${lastMsg.content}` : 'Sin mensajes'}
                    </p>
                    {((conv.labels && conv.labels.length > 0) || conv.client_id || conv.ai_paused) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {conv.client_id && (
                          <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-semibold text-emerald-300">
                            BD
                          </span>
                        )}
                        {conv.ai_paused && (
                          <span className="rounded bg-amber-400/20 px-1 py-0.2 text-[9px] font-semibold text-amber-300">
                            Humano
                          </span>
                        )}
                        {(conv.labels || []).slice(0, 2).map((lbl) => (
                          <span
                            key={lbl}
                            className={`rounded border px-1.5 py-0.2 text-[9px] font-medium ${getLabelStyle(lbl)}`}
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT PANE: ACTIVE CHAT THREAD */}
      {activeConv ? (
        <div
          className={`flex min-h-0 min-w-0 flex-1 flex-col bg-zinc-950 ${
            mobileShowThread ? 'flex' : 'hidden md:flex'
          }`}
        >
          {/* Chat Header */}
          <header className="shrink-0 space-y-2 border-b border-zinc-800 bg-zinc-900/90 px-3 py-2.5 sm:px-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 md:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    activeConv.channel === 'whatsapp'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : activeConv.channel === 'instagram'
                      ? 'bg-pink-500/20 text-pink-300'
                      : 'bg-amber-400/20 text-amber-300'
                  }`}
                >
                  {getInitials(getDisplayName(activeConv))}
                </div>

                <div className="min-w-0">
                  {editingName ? (
                    <form onSubmit={handleSaveRename} className="flex items-center gap-1">
                      <input
                        type="text"
                        autoFocus
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="w-40 rounded-lg border border-amber-400 bg-zinc-950 px-2 py-0.5 text-xs font-semibold text-white focus:outline-none sm:w-52"
                      />
                      <button type="submit" className="rounded bg-emerald-500 p-1 text-zinc-950 hover:bg-emerald-400">
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingName(false)}
                        className="rounded bg-zinc-800 p-1 text-zinc-300 hover:bg-zinc-700"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <h4 className="truncate text-sm font-bold text-white">{getDisplayName(activeConv)}</h4>
                      <button
                        type="button"
                        onClick={() => {
                          setNameInput(getDisplayName(activeConv));
                          setEditingName(true);
                        }}
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-amber-400"
                        title="Cambiar nombre del contacto"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                    <span className="font-semibold uppercase text-zinc-300">
                      {activeConv.channel === 'whatsapp' ? 'WhatsApp' : activeConv.channel === 'instagram' ? 'Instagram' : 'Web'}
                    </span>
                    {activeConv.stage && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          activeConv.stage === 'CIERRE'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : activeConv.stage === 'ESCALADO'
                            ? 'bg-rose-500/20 text-rose-300'
                            : activeConv.stage === 'OBJECION'
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {activeConv.stage}
                      </span>
                    )}
                    {activeConv.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" /> {activeConv.phone}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Header Action Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleStar(activeConv.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    activeConv.is_starred
                      ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                      : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-amber-400/40'
                  }`}
                  title="Al marcar estrella se exporta a Markdown y ejecuta automatizaciones"
                >
                  <Star className={`h-3.5 w-3.5 ${activeConv.is_starred ? 'fill-amber-400 text-amber-400' : ''}`} />
                  {activeConv.is_starred ? 'Destacado' : 'Estrella'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowLabelMenu((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  <Tag className="h-3 w-3 text-sky-400" /> Etiquetas
                </button>

                {activeConv.client_id ? (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                    <UserCheck className="h-3 w-3" /> En BD
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveToDb}
                    disabled={savingClient}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                  >
                    <UserPlus className="h-3 w-3" /> {savingClient ? '...' : 'Añadir a Clientes'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleAi(activeConv.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    activeConv.ai_paused
                      ? 'border border-amber-400/40 bg-amber-400/15 text-amber-300'
                      : 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {activeConv.ai_paused ? <Pause className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
                  {activeConv.ai_paused ? 'Humano' : 'IA Activa'}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleArchive(activeConv.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-zinc-800"
                  title={activeConv.is_archived ? 'Desarchivar chat' : 'Archivar chat'}
                >
                  {activeConv.is_archived ? <ArchiveRestore className="h-3 w-3" /> : <Archive className="h-3 w-3" />}
                  {activeConv.is_archived ? 'Restaurar' : 'Archivar'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`¿Eliminar permanentemente el chat con "${getDisplayName(activeConv)}"?`)) {
                      onDeleteConversation(activeConv.id);
                      setMobileShowThread(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                  title="Eliminar chat permanentemente"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Active Labels Bar & WhatsApp Business Label Picker */}
            {((activeConv.labels && activeConv.labels.length > 0) || showLabelMenu) && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-800/70 pt-2">
                {(activeConv.labels || []).map((lbl) => (
                  <span
                    key={lbl}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getLabelStyle(lbl)}`}
                  >
                    {lbl}
                    <button type="button" onClick={() => toggleLabelOnActive(lbl)} className="hover:text-white">
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {showLabelMenu && (
              <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_LABELS.map((preset) => {
                    const active = (activeConv.labels || []).includes(preset.name);
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => toggleLabelOnActive(preset.name)}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                          active ? `${preset.badgeClass} ring-1 ring-white/40` : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
                <form onSubmit={addCustomLabel} className="flex gap-1.5">
                  <input
                    type="text"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="Nueva etiqueta personalizada..."
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-500 px-3 py-1 text-xs font-semibold text-zinc-950 hover:bg-sky-400"
                  >
                    Añadir
                  </button>
                </form>
              </div>
            )}
          </header>

          {/* Messages Bubbles */}
          <div
            className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4"
            style={{
              backgroundImage: 'radial-gradient(rgba(255,255,255,0.03) 1px, transparent 0)',
              backgroundSize: '20px 20px',
            }}
          >
            {activeConv.messages.map((m) => {
              const isUser = m.role === 'user';
              return (
                <div key={m.id} className={`flex ${isUser ? 'justify-start' : 'justify-end'}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs shadow-sm sm:text-sm ${
                      isUser
                        ? 'rounded-tl-sm bg-zinc-800 text-zinc-100'
                        : activeConv.channel === 'whatsapp'
                        ? 'rounded-tr-sm bg-emerald-700/85 text-white'
                        : activeConv.channel === 'instagram'
                        ? 'rounded-tr-sm bg-pink-600/85 text-white'
                        : 'rounded-tr-sm bg-amber-500/90 text-zinc-950'
                    }`}
                  >
                    {m.attachment_url && <a href={m.attachment_url} target="_blank" rel="noreferrer"><img src={m.attachment_url} alt="Imagen compartida" loading="lazy" className="mb-1 max-h-64 rounded-xl object-contain" /></a>}
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    <div
                      className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                        isUser
                          ? 'text-zinc-400'
                          : activeConv.channel === 'whatsapp'
                          ? 'text-emerald-200/80'
                          : activeConv.channel === 'instagram'
                          ? 'text-pink-100/80'
                          : 'text-zinc-900/75'
                      }`}
                    >
                      <span>{formatTime(m.created_at)}</span>
                      {!isUser && <CheckCheck className="h-3 w-3" />}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Message Composer */}
          <form
            onSubmit={handleSend}
            className="flex shrink-0 items-center gap-1.5 border-t border-zinc-800 bg-zinc-900/95 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:gap-2 sm:px-3.5 sm:py-2.5"
          >
            {activeConv.channel === 'web' && <>
              <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => void sendImage(e.target.files?.[0])} />
              <button type="button" disabled={imageBusy} onClick={() => imageInputRef.current?.click()} title="Adjuntar imagen" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"><ImagePlus className="h-4 w-4" /></button>
            </>}
            <button
              type="button"
              disabled={drafting}
              onClick={async () => {
                setDrafting(true);
                try {
                  const suggestion = await onDraftReply(activeConv.id);
                  if (suggestion) setDraft(suggestion);
                } finally {
                  setDrafting(false);
                }
              }}
              title="Sugerir respuesta con IA (estilo humano)"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 p-0 text-[11px] font-semibold text-amber-300 transition hover:bg-amber-400/20 disabled:opacity-50 sm:w-auto sm:px-3"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{drafting ? 'Pensando...' : 'Sugerir IA'}</span>
            </button>
            <input
              type="text"
              enterKeyHint="send"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                activeConv.channel === 'whatsapp'
                  ? 'Escribe un mensaje para enviar por WhatsApp...'
                  : activeConv.channel === 'instagram'
                  ? 'Escribe un mensaje para enviar por Instagram DM...'
                  : 'Escribe una respuesta manual en el chat...'
              }
              className="h-11 min-w-0 flex-1 rounded-full border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none sm:px-4 sm:text-sm"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label={sending ? 'Enviando mensaje' : 'Enviar mensaje'}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${
                activeConv.channel === 'whatsapp'
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                  : activeConv.channel === 'instagram'
                  ? 'bg-pink-500 text-zinc-950 hover:bg-pink-400'
                  : 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
              }`}
              title="Enviar mensaje"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          {imageBusy && <p className="bg-zinc-900 px-3 py-1 text-center text-[11px] text-zinc-400">Comprimiendo y enviando imagen…</p>}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-zinc-500">
          <MessageCircle className="mb-3 h-10 w-10 text-zinc-700" />
          <p className="text-sm font-medium text-zinc-300">Selecciona una conversación</p>
          <p className="mt-1 text-xs">Aquí verás los chats de WhatsApp y del sitio web en tiempo real.</p>
        </div>
      )}
    </div>
  );
}
