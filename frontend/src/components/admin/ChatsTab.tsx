import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ExternalLink, FlaskConical, MessageCircle } from 'lucide-react';
import { apiFetch, esAtencion } from '../../api';
import { compressChatImage } from '../../utils/chatImage';
import { CabeceraChat } from './chats/CabeceraChat';
import { type ChannelFilter, type ChatsTabProps, PRESET_LABELS, getDisplayName } from './chats/comun';
import { ListaConversaciones } from './chats/ListaConversaciones';
import { Mensajes } from './chats/Mensajes';
import { Redactor } from './chats/Redactor';
import { Simulador } from './chats/Simulador';
import { useAvisosPush } from './chats/useAvisosPush';
import { useHilo } from './chats/useHilo';

export function ChatsTab({
  standalone = false,
  fullSpace = false,
  conversations,
  connected,
  onLoadMoreChats,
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
  const { selectedId, threadOpen, open: openThread, close: closeThread, keep: keepThread } = useHilo(conversations[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('active');
  const [labelFilter, setLabelFilter] = useState<string>('');
  const [showSimulator, setShowSimulator] = useState(false);
  const [simChannel, setSimChannel] = useState<'whatsapp' | 'instagram'>('whatsapp');

  // Un borrador por conversación: nunca se envía a otra.
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [sending, setSending] = useState(false);
  const [drafting, setDrafting] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [savingClient, setSavingClient] = useState(false);
  const [showLabelMenu, setShowLabelMenu] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const { pushEnabled, pushBusy, enablePush, disablePush } = useAvisosPush();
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

  const draftId = activeConv?.id ?? 0;
  const draft = drafts[draftId] ?? '';
  const setDraft = (value: string) => setDrafts((current) => ({ ...current, [draftId]: value }));

  useEffect(() => {
    if (activeConv) keepThread(activeConv.id);
    setEditingName(false);
    setShowLabelMenu(false);
    if (activeConv) {
      setNameInput(getDisplayName(activeConv));
    }
  }, [activeConv?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.id, activeConv?.messages.at(-1)?.id]);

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
          threadOpen ? 'hidden' : 'flex flex-1 md:flex-none'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Chats</h3>
            <span role="status" className={`inline-flex items-center gap-1 text-xs font-medium ${connected ? 'text-emerald-400' : 'text-amber-400'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} aria-hidden="true" /> {connected ? 'En vivo' : 'Reconectando…'}
            </span>
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-300">
              {filteredConversations.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
          {!standalone && <a href="/admin-chat" target="_blank" rel="noopener noreferrer" aria-label="Abrir bandeja en una pestaña aparte" title="Abrir bandeja independiente" className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-zinc-700 px-2 py-1 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"><ExternalLink className="h-3 w-3" /><span className="hidden sm:inline">Abrir aparte</span></a>}
          <button type="button" disabled={pushBusy} onClick={() => pushEnabled ? void disablePush() : void enablePush()} title="Avisarme de mensajes nuevos" className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold ${pushEnabled ? 'bg-emerald-500/15 text-emerald-300' : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'}`}>
            <Bell className="h-3 w-3" /> {pushBusy ? '...' : pushEnabled ? 'Avisos activos' : 'Activar avisos'}
          </button>
          {!esAtencion() && <button
            type="button"
            onClick={() => setShowSimulator((v) => !v)}
            className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition ${
              showSimulator
                ? 'bg-emerald-500 text-zinc-950'
                : 'border border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <FlaskConical className="h-3 w-3" /> Simulador
          </button>}
          </div>
        </div>

        {showSimulator && (
          <Simulador
            waSim={waSim} setWaSim={setWaSim} waLoading={waLoading} onSimulateWhatsApp={onSimulateWhatsApp}
            igSim={igSim} setIgSim={setIgSim} igLoading={igLoading} onSimulateInstagram={onSimulateInstagram}
            simChannel={simChannel} setSimChannel={setSimChannel} onClose={() => setShowSimulator(false)}
          />
        )}

        <ListaConversaciones
          search={search} setSearch={setSearch} labelFilter={labelFilter} setLabelFilter={setLabelFilter}
          allUsedLabels={allUsedLabels} channelFilter={channelFilter} setChannelFilter={setChannelFilter}
          filteredConversations={filteredConversations} activeId={activeConv?.id} onToggleStar={onToggleStar}
          onSelect={openThread} onLoadMore={onLoadMoreChats}
        />
      </aside>

      {/* RIGHT PANE: ACTIVE CHAT THREAD */}
      {activeConv ? (
        <div
          className={`flex min-h-0 min-w-0 flex-1 flex-col bg-zinc-950 ${
            threadOpen ? 'flex' : 'hidden md:flex'
          }`}
        >
          <CabeceraChat
            activeConv={activeConv} onToggleStar={onToggleStar} onToggleAi={onToggleAi}
            onToggleArchive={onToggleArchive} onDeleteConversation={onDeleteConversation}
            onBack={closeThread} editingName={editingName} setEditingName={setEditingName}
            nameInput={nameInput} setNameInput={setNameInput} handleSaveRename={handleSaveRename}
            savingClient={savingClient} handleSaveToDb={handleSaveToDb} showLabelMenu={showLabelMenu}
            setShowLabelMenu={setShowLabelMenu} customLabel={customLabel} setCustomLabel={setCustomLabel}
            toggleLabelOnActive={toggleLabelOnActive} addCustomLabel={addCustomLabel}
          />

          <Mensajes activeConv={activeConv} messagesEndRef={messagesEndRef} />

          <Redactor
            activeConv={activeConv} onDraftReply={onDraftReply} draft={draft} setDraft={setDraft}
            sending={sending} drafting={drafting} setDrafting={setDrafting} imageBusy={imageBusy}
            imageInputRef={imageInputRef} sendImage={sendImage} handleSend={handleSend}
          />
          {imageBusy && <p className="bg-zinc-900 px-3 py-1 text-center text-xs text-zinc-400">Comprimiendo y enviando imagen…</p>}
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
