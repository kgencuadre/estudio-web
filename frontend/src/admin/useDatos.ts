import { t } from '../lib/terms';
import { on } from '../lib/modules';
import { useEffect, useRef, useState } from 'react';
import { useEnVivo } from '../components/admin/chats/useEnVivo';
import { EMPTY_COUNTS, type InboxCounts } from '../components/admin/chats/organizar';
import { ApiError, apiFetch, clearAdminToken, esAtencion } from '../api';
import type { AIConfigData, ProviderStatusInfo } from '../components/admin/AiTrainingTab';
import type { DriveConfigData } from '../components/admin/GalleriesTab';
import { DEFAULT_SITE_CONTENT, type SiteContentData } from '../components/admin/WebsiteContentTab';
import type {
  Appointment,
  AutomationRun,
  AutomationWorkflow,
  Booking,
  Client,
  Conversation,
  EmailConfigData,
  EmailLog,
  MessageContentSettingsData,
  Gallery,
  Package,
} from '../types';
import type { DashboardStats, Tab } from './comun';

const CHAT_PAGE = 100;

interface OpcionesDatos {
  token: string | null;
  setToken: (token: string | null) => void;
  tab: Tab;
  standaloneChat: boolean;
  showToast: (type: 'error' | 'success', message: string) => void;
}

const MAX_WAIT_MS = 3_600_000;

export function useDatos({ token, setToken, tab, standaloneChat, showToast }: OpcionesDatos) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteContentData>(DEFAULT_SITE_CONTENT);
  const [siteSettingsDraft, setSiteSettingsDraft] = useState<SiteContentData>(siteSettings);
  useEffect(() => {
    if (siteSettings.studio_name) document.title = standaloneChat ? `Bandeja | ${siteSettings.studio_name}` : `Panel de administración | ${siteSettings.studio_name}`;
  }, [siteSettings.studio_name, standaloneChat]);
  const [clients, setClients] = useState<Client[]>([]);
  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [workflows, setWorkflows] = useState<AutomationWorkflow[]>([]);
  const [automationRuns, setAutomationRuns] = useState<AutomationRun[]>([]);

  // Google Drive Config
  const [driveCfg, setDriveCfg] = useState<DriveConfigData>({
    enabled: false,
    connected: false,
    connected_email: '',
    client_id: '',
    has_client_secret: false,
    root_folder_id: '',
    last_error: '',
  });

  // Email System Config
  const [emailCfg, setEmailCfg] = useState<EmailConfigData>({
    smtp_host: 'smtp.gmail.com',
    smtp_port: 587,
    sender_name: '',
    sender_email: '',
    has_app_password: false,
    service_policies: '',
    enabled: false,
    last_error: '',
    gmail_connected: false,
    gmail_connected_email: '',
  });
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [messageContent, setMessageContent] = useState<MessageContentSettingsData>({
    email_templates: {
      appointment_confirmation: { label: t('Confirmación de {cita}'), subject: '', body: '' },
      gallery_link: { label: 'Enlace de galería', subject: '', body: '' },
      followup: { label: 'Seguimiento', subject: '', body: '' },
      policies: { label: 'Políticas de servicio', subject: '', body: '' },
    },
    ai_guidance: '',
    ai_fallback: { booking: '', gallery: '', general: '' },
    appointment_email_enabled: true,
  });

  const [selectedClient, setSelectedClient] = useState<Client | null>(null);

  // AI Training Config
  const [aiCfg, setAiCfg] = useState<AIConfigData>({
    has_gemini_key: false,
    gemini_key_preview: '',
    has_deepseek_key: false,
    deepseek_key_preview: '',
    has_claude_key: false,
    claude_key_preview: '',
    has_openai_key: false,
    openai_key_preview: '',
    has_openrouter_key: false,
    openrouter_key_preview: '',
    gemini_model: 'gemini-3.5-flash',
    deepseek_model: 'deepseek-chat',
    claude_model: 'claude-sonnet-4-20250514',
    openai_model: 'gpt-4o-mini',
    openrouter_model: 'openrouter/free',
    provider_priority: ['gemini', 'deepseek', 'claude', 'openai', 'openrouter'],
    last_provider_used: '',
    identity: '',
    personality: '',
    conversation_flow: '',
    studio_info: '',
    faq: '',
    limits: '',
    examples: '',
    conversation_files: [],
    last_error: '',
  });
  const [providerStatus, setProviderStatus] = useState<Record<string, ProviderStatusInfo>>({});

  const chatLimit = useRef(CHAT_PAGE);
  const [inboxCounts, setInboxCounts] = useState<InboxCounts>(EMPTY_COUNTS);
  // La lista y los contadores se piden juntos para que nunca se contradigan.
  // Dos pedidos pueden llegar en desorden: el que se pidió antes no pisa al más nuevo.
  const asked = useRef(0);
  const newest = useRef<{ turn: number; list: Conversation[] }>({ turn: 0, list: [] });
  const fetchConversations = async () => {
    const turn = ++asked.current;
    const [list, counts] = await Promise.all([
      apiFetch<Conversation[]>(`/api/admin/conversations?limit=${chatLimit.current}`, {}, true),
      apiFetch<InboxCounts>('/api/admin/inbox/counts', {}, true),
    ]);
    if (turn < newest.current.turn) return newest.current.list;
    newest.current = { turn, list };
    setInboxCounts(counts);
    return list;
  };

  // Atención solo pide lo que puede ver: cualquier otra lectura devolvería 403.
  const loadStaff = async () => {
    const [cv, ap, pk, studio] = await Promise.all([
      fetchConversations(),
      on('agenda') ? apiFetch<Appointment[]>('/api/admin/appointments', {}, true) : [],
      apiFetch<Package[]>('/api/packages'),
      apiFetch<{ studio_name: string }>('/api/studio'),
    ]);
    setStats(null);
    setClients([]);
    setConversations(cv);
    setAppointments(ap);
    setPackages(pk);
    setSiteSettings((prev) => ({ ...prev, studio_name: studio.studio_name }));
  };

  const loadAll = async () => {
    try {
      if (esAtencion()) return await loadStaff();
      const [st, cl, ga, bk, pk, cv, ac, ap, wf, ar, dc, ec, el, mc, ss] = await Promise.all([
        apiFetch<DashboardStats>('/api/admin/dashboard', {}, true),
        apiFetch<Client[]>('/api/admin/clients', {}, true),
        on('galerias') ? apiFetch<Gallery[]>('/api/admin/galleries', {}, true) : [],
        apiFetch<Booking[]>('/api/admin/bookings', {}, true),
        apiFetch<Package[]>('/api/admin/packages', {}, true),
        fetchConversations(),
        apiFetch<AIConfigData>('/api/admin/ai-config', {}, true),
        on('agenda') ? apiFetch<Appointment[]>('/api/admin/appointments', {}, true) : [],
        apiFetch<AutomationWorkflow[]>('/api/admin/automations', {}, true),
        apiFetch<AutomationRun[]>('/api/admin/automations/runs', {}, true),
        on('galerias') ? apiFetch<DriveConfigData>('/api/admin/drive-config', {}, true) : null,
        apiFetch<EmailConfigData>('/api/admin/email-config', {}, true),
        apiFetch<EmailLog[]>('/api/admin/emails/logs', {}, true),
        apiFetch<MessageContentSettingsData>('/api/admin/message-content-settings', {}, true),
        apiFetch<SiteContentData>('/api/admin/site-settings', {}, true),
      ]);
      setStats(st);
      setClients(cl);
      setGalleries(ga);
      setBookings(bk);
      setPackages(pk);
      setConversations(cv);
      setAiCfg(ac);
      if (ac.cached_status) {
        setProviderStatus(ac.cached_status);
      }
      setAppointments(ap);
      setWorkflows(wf);
      setAutomationRuns(ar);
      if (dc) setDriveCfg(dc);
      setEmailCfg(ec);
      setEmailLogs(el);
      setMessageContent(mc);
      setSiteSettings(ss);
      setSiteSettingsDraft(ss);
      if (selectedClient) {
        const updated = cl.find((c) => c.id === selectedClient.id);
        if (updated) setSelectedClient(updated);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAdminToken();
        setToken(null);
        return;
      }
      showToast('error', err instanceof Error ? err.message : 'No se pudo cargar el panel. Revisa tu conexión e inténtalo de nuevo.');
    }
  };

  const refreshDashboard = async () => {
    if (esAtencion()) return;
    setStats(await apiFetch<DashboardStats>('/api/admin/dashboard', {}, true));
  };

  const refreshClients = async () => {
    if (esAtencion()) return;
    const cl = await apiFetch<Client[]>('/api/admin/clients', {}, true);
    setClients(cl);
    if (selectedClient) {
      setSelectedClient(cl.find((c) => c.id === selectedClient.id) ?? null);
    }
  };

  const refreshGalleries = async () => {
    if (on('galerias')) setGalleries(await apiFetch<Gallery[]>('/api/admin/galleries', {}, true));
  };

  const refreshAppointments = async () => {
    if (on('agenda')) setAppointments(await apiFetch<Appointment[]>('/api/admin/appointments', {}, true));
  };

  const refreshPackages = async () => {
    setPackages(await apiFetch<Package[]>('/api/admin/packages', {}, true));
  };

  const refreshBookings = async () => {
    setBookings(await apiFetch<Booking[]>('/api/admin/bookings', {}, true));
  };

  const refreshConversations = async () => {
    setConversations(await fetchConversations());
  };

  const refreshAutomations = async () => {
    const [wf, ar] = await Promise.all([
      apiFetch<AutomationWorkflow[]>('/api/admin/automations', {}, true),
      apiFetch<AutomationRun[]>('/api/admin/automations/runs', {}, true),
    ]);
    setWorkflows(wf);
    setAutomationRuns(ar);
  };

  useEffect(() => {
    if (token) {
      loadAll();
    }
  }, [token]);

  const loadMoreChats = async () => {
    chatLimit.current += CHAT_PAGE;
    await refreshConversations();
  };

  // Una pausa que vence no avisa: se vuelve a pedir la lista a esa hora.
  useEffect(() => {
    const times = conversations.flatMap((c) => (c.ai_paused && c.ai_resume_at ? [Date.parse(c.ai_resume_at)] : []));
    if (!times.length) return;
    const wait = Math.min(Math.max(Math.min(...times) - Date.now(), 1000), MAX_WAIT_MS);
    const timer = window.setTimeout(() => void refreshConversations().catch(() => {}), wait);
    return () => window.clearTimeout(timer);
  }, [conversations]);

  const connected = useEnVivo(Boolean(token) && tab === 'chats', refreshConversations);

  return {
    stats, siteSettings, setSiteSettings, siteSettingsDraft, setSiteSettingsDraft, clients, galleries, bookings, packages,
    conversations, inboxCounts, appointments, workflows, automationRuns, driveCfg, setDriveCfg, emailCfg, setEmailCfg, emailLogs, setEmailLogs,
    messageContent, setMessageContent, aiCfg, setAiCfg, providerStatus, setProviderStatus, selectedClient, setSelectedClient,
    loadAll, refreshDashboard, refreshClients, refreshGalleries, refreshAppointments, refreshPackages, refreshBookings,
    refreshConversations, refreshAutomations, connected, loadMoreChats,
    hasMoreChats: conversations.length >= chatLimit.current,
  };
}

export type Datos = ReturnType<typeof useDatos>;
