import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Camera,
  BookOpen,
  LayoutDashboard,
  Inbox,
  Image as ImageIcon,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Package as PackageIcon,
  Sparkles,
  Settings,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { ApiError, apiFetch, clearAdminToken, getAdminToken, setAdminToken } from '../api';
import { AgendaTab } from '../components/admin/AgendaTab';
import { AI_SECTION_FIELDS, AiTrainingTab, type AIConfigData, type ProviderStatusInfo } from '../components/admin/AiTrainingTab';
import { AutomationsTab } from '../components/admin/AutomationsTab';
import { BookingsTab } from '../components/admin/BookingsTab';
import { ChatsTab } from '../components/admin/ChatsTab';
import { ClientsTab } from '../components/admin/ClientsTab';
import { DashboardTab } from '../components/admin/DashboardTab';
import { EmailsTab } from '../components/admin/EmailsTab';
import { MessageContentTab } from '../components/admin/MessageContentTab';
import { GalleriesTab, type DriveConfigData, type ExpiryUnit } from '../components/admin/GalleriesTab';
import { PackagesTab } from '../components/admin/PackagesTab';
import { PasswordPanel } from '../components/admin/PasswordPanel';
import { UpdatePanel } from '../components/admin/UpdatePanel';
import { DEFAULT_SITE_CONTENT, WebsiteContentTab, type SiteContentData } from '../components/admin/WebsiteContentTab';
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

const COLOR_OPTIONS = [
  { name: 'Azul', hex: '#3b82f6' },
  { name: 'Verde', hex: '#10b981' },
  { name: 'Morado', hex: '#8b5cf6' },
  { name: 'Ámbar', hex: '#f59e0b' },
  { name: 'Rojo', hex: '#ef4444' },
  { name: 'Rosa', hex: '#ec4899' },
];

function localDateInputValue(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isStandaloneAppDisplayMode(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

type Tab = 'dashboard' | 'clients' | 'agenda' | 'galleries' | 'bookings' | 'packages' | 'chats' | 'emails' | 'messages' | 'automations' | 'ai' | 'settings' | 'website';

interface DashboardStats {
  clients_count: number;
  total_revenue: number;
  galleries_count: number;
  bookings_new_count: number;
  conversations_count: number;
  gemini_configured: boolean;
  last_ai_error?: string;
  whatsapp_configured: boolean;
  instagram_configured?: boolean;
}

export function AdminPage({ standaloneChat = false }: { standaloneChat?: boolean }) {
  useEffect(() => {
    document.title = standaloneChat ? 'Bandeja | KG.Encuadre' : 'Panel de administración';
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement('meta');
      robots.name = 'robots';
      document.head.appendChild(robots);
    }
    robots.content = 'noindex, nofollow';
    return () => {
      document.title = 'Estudio Fotográfico';
      robots?.remove();
    };
  }, [standaloneChat]);

  const [token, setToken] = useState<string | null>(() => getAdminToken());
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [passkeyConfig, setPasskeyConfig] = useState<{registered:boolean;require_on_app_open:boolean}>({registered:false,require_on_app_open:false});
  const [passkeyConfigLoaded, setPasskeyConfigLoaded] = useState(false);
  const [appPasskeyUnlocked, setAppPasskeyUnlocked] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void apiFetch<typeof passkeyConfig>('/api/admin/passkeys/config').then(cfg => {
      if (!cancelled) {
        setPasskeyConfig(cfg);
        setPasskeyConfigLoaded(true);
      }
    }).catch(() => {
      // A configuration lookup failure must never erase an existing session
      // or prevent the installed app from rendering.
      if (!cancelled) setPasskeyConfigLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  const configureFaceId = async () => {
    setPasskeyBusy(true);
    try {
      const options = await apiFetch<any>('/api/admin/passkeys/registration/options', {method:'POST'}, true);
      const credential = await navigator.credentials.create({publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options)}) as PublicKeyCredential;
      await apiFetch('/api/admin/passkeys/registration/verify', {method:'POST',body:JSON.stringify({credential:credential.toJSON()})}, true);
      const cfg = await apiFetch<typeof passkeyConfig>('/api/admin/passkeys/config'); setPasskeyConfig(cfg);
      const saved = await apiFetch<typeof passkeyConfig>('/api/admin/passkeys/config',{method:'PUT',body:JSON.stringify({require_on_app_open:true})},true); setPasskeyConfig(saved);
    } catch (err) { showToast('error', err instanceof Error ? err.message : 'No se pudo configurar Face ID'); }
    finally { setPasskeyBusy(false); }
  };

  const loginWithPasskey = async () => {
    setPasskeyBusy(true);
    setLoginError('');
    try {
      if (!window.isSecureContext || !('PublicKeyCredential' in window) || !navigator.credentials) {
        throw new Error('Safari necesita una conexión HTTPS y compatibilidad con llaves de acceso.');
      }
      const options = await apiFetch<any>('/api/admin/passkeys/authentication/options', { method: 'POST' });
      const credential = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) }) as PublicKeyCredential | null;
      if (!credential) return;
      const result = await apiFetch<{ token: string }>('/api/admin/passkeys/authentication/verify', {
        method: 'POST', body: JSON.stringify({ credential: credential.toJSON() }),
      });
      setAdminToken(result.token);
      setToken(result.token);
      if (standaloneChat) setAppPasskeyUnlocked(true);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Face ID.');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const [tab, setTab] = useState<Tab>(() => {
    // iOS home-screen apps can keep the original /admin launch URL even after
    // the dedicated /admin-chat app is added. Open the inbox in either case.
    if (standaloneChat || isStandaloneAppDisplayMode()) return 'chats';
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('tab');
    if (params.has('conversation')) return 'chats';
    const validTabs: Tab[] = ['dashboard', 'clients', 'agenda', 'galleries', 'bookings', 'packages', 'chats', 'emails', 'messages', 'automations', 'ai', 'settings', 'website'];
    if (requested && validTabs.includes(requested as Tab)) return requested as Tab;
    return 'dashboard';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const showToast = (type: 'error' | 'success', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 4000);
  };

  const runAction = async (fn: () => Promise<void>, successMessage?: string) => {
    try {
      await fn();
      if (successMessage) showToast('success', successMessage);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Ocurrió un error inesperado');
    }
  };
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
  const [autoTesting, setAutoTesting] = useState(false);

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
  const [driveSecret, setDriveSecret] = useState('');
  const [driveSaved, setDriveSaved] = useState(false);

  // Email System Config
  const [emailCfg, setEmailCfg] = useState<EmailConfigData>({
    smtp_host: 'smtp.gmail.com',
    smtp_port: 587,
    sender_name: 'KG.Encuadre',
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
      appointment_confirmation: { label: 'Confirmación de cita', subject: '', body: '' },
      gallery_link: { label: 'Enlace de galería', subject: '', body: '' },
      followup: { label: 'Seguimiento', subject: '', body: '' },
      policies: { label: 'Políticas de servicio', subject: '', body: '' },
    },
    ai_guidance: '',
    ai_fallback: { booking: '', gallery: '', general: '' },
    appointment_email_enabled: true,
  });
  const [savingMessageContent, setSavingMessageContent] = useState(false);
  const [messageContentSaved, setMessageContentSaved] = useState(false);

  // Appointment Modal
  const [showApptModal, setShowApptModal] = useState(false);
  const [editingApptId, setEditingApptId] = useState<number | null>(null);
  const [apptForm, setApptForm] = useState({
    title: '',
    client_id: null as number | null,
    client_name: '',
    phone: '',
    package_name: '',
    date: '',
    time: '10:00',
    duration_minutes: 60,
    is_personal: false,
    location: '',
    assigned_to: '',
    status: 'confirmada',
    notes: '',
  });

  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [copiedSlug, setCopiedSlug] = useState('');

  // Client Modal (Create / Edit)
  const [showClientModal, setShowClientModal] = useState(false);
  const [editingClientId, setEditingClientId] = useState<number | null>(null);
  const [clientForm, setClientForm] = useState({
    name: '',
    phone: '',
    email: '',
    color_tag: '#3b82f6',
    tag_label: 'Nuevo',
    package_id: '',
    total_amount: '0',
    amount_paid: '0',
    session_date: '',
    notes: '',
  });

  // Package Modal (Create / Edit)
  const [showPkgModal, setShowPkgModal] = useState(false);
  const [editingPkgId, setEditingPkgId] = useState<number | null>(null);
  const [pkgForm, setPkgForm] = useState({
    name: '',
    price: '',
    description: '',
    deliverables: '',
    is_popular: false,
    is_active: true,
  });

  // WhatsApp Simulator
  const [waSim, setWaSim] = useState({
    phone: '+5491155551234',
    name: 'Sofía Martínez',
    message: '',
  });
  const [waLoading, setWaLoading] = useState(false);

  // Instagram Simulator
  const [igSim, setIgSim] = useState({
    username: '@sofia.fotos',
    message: '',
  });
  const [igLoading, setIgLoading] = useState(false);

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
  const [apiKeysDraft, setApiKeysDraft] = useState({ gemini: '', deepseek: '', claude: '', openai: '', openrouter: '' });
  const [providerStatus, setProviderStatus] = useState<Record<string, ProviderStatusInfo>>({});
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [applyingAi, setApplyingAi] = useState(false);
  const [aiSaved, setAiSaved] = useState(false);
  const [aiTestMsg, setAiTestMsg] = useState('');
  const [aiTestLog, setAiTestLog] = useState<{ role: string; content: string; fallback?: boolean }[]>([]);
  const [aiTestLoading, setAiTestLoading] = useState(false);

  const loadAll = async () => {
    try {
      const [st, cl, ga, bk, pk, cv, ac, ap, wf, ar, dc, ec, el, mc, ss] = await Promise.all([
        apiFetch<DashboardStats>('/api/admin/dashboard', {}, true),
        apiFetch<Client[]>('/api/admin/clients', {}, true),
        apiFetch<Gallery[]>('/api/admin/galleries', {}, true),
        apiFetch<Booking[]>('/api/admin/bookings', {}, true),
        apiFetch<Package[]>('/api/admin/packages', {}, true),
        apiFetch<Conversation[]>('/api/admin/conversations', {}, true),
        apiFetch<AIConfigData>('/api/admin/ai-config', {}, true),
        apiFetch<Appointment[]>('/api/admin/appointments', {}, true),
        apiFetch<AutomationWorkflow[]>('/api/admin/automations', {}, true),
        apiFetch<AutomationRun[]>('/api/admin/automations/runs', {}, true),
        apiFetch<DriveConfigData>('/api/admin/drive-config', {}, true),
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
      setDriveCfg(dc);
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
    setStats(await apiFetch<DashboardStats>('/api/admin/dashboard', {}, true));
  };

  const refreshClients = async () => {
    const cl = await apiFetch<Client[]>('/api/admin/clients', {}, true);
    setClients(cl);
    if (selectedClient) {
      setSelectedClient(cl.find((c) => c.id === selectedClient.id) ?? null);
    }
  };

  const refreshGalleries = async () => {
    setGalleries(await apiFetch<Gallery[]>('/api/admin/galleries', {}, true));
  };

  const refreshAppointments = async () => {
    setAppointments(await apiFetch<Appointment[]>('/api/admin/appointments', {}, true));
  };

  const refreshPackages = async () => {
    setPackages(await apiFetch<Package[]>('/api/admin/packages', {}, true));
  };

  const refreshBookings = async () => {
    setBookings(await apiFetch<Booking[]>('/api/admin/bookings', {}, true));
  };

  const refreshConversations = async () => {
    setConversations(await apiFetch<Conversation[]>('/api/admin/conversations', {}, true));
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

  useEffect(() => {
    if (!token || tab !== 'chats') return;

    let cancelled = false;
    let timer = 0;
    const refreshWhileOpen = async () => {
      if (document.visibilityState === 'visible') {
        try {
          const updated = await apiFetch<Conversation[]>('/api/admin/conversations', {}, true);
          if (!cancelled) setConversations(updated);
        } catch {
          // A transient network error should not stop the live refresh loop.
        }
      }
      if (!cancelled) timer = window.setTimeout(refreshWhileOpen, 3000);
    };

    void refreshWhileOpen();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [token, tab]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiFetch<{ token: string }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      setAdminToken(res.token);
      setToken(res.token);
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    }
  };

  const handleLogout = () => {
    clearAdminToken();
    setToken(null);
  };

  const copyGalleryLink = (slug: string) => {
    const url = `${window.location.origin}/cliente/galeria/${slug}`;
    navigator.clipboard.writeText(url);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(''), 2000);
  };

  const openNewClient = () => {
    setEditingClientId(null);
    setClientForm({
      name: '',
      phone: '',
      email: '',
      color_tag: '#3b82f6',
      tag_label: 'Nuevo',
      package_id: '',
      total_amount: '0',
      amount_paid: '0',
      session_date: '',
      notes: '',
    });
    setShowClientModal(true);
  };

  const openEditClient = (c: Client) => {
    setEditingClientId(c.id);
    setClientForm({
      name: c.name,
      phone: c.phone || '',
      email: c.email || '',
      color_tag: c.color_tag || '#3b82f6',
      tag_label: c.tag_label || 'Cliente',
      package_id: c.package_id ? String(c.package_id) : '',
      total_amount: String(c.total_amount ?? 0),
      amount_paid: String(c.amount_paid ?? 0),
      session_date: c.session_date || '',
      notes: c.notes || '',
    });
    setShowClientModal(true);
  };

  // Si ya hay alguien con ese teléfono o correo: abrir su ficha, o crear otra si se pide.
  const createClient = async (payload: object): Promise<Client | null> => {
    const send = (body: object) =>
      apiFetch<Client>('/api/admin/clients', { method: 'POST', body: JSON.stringify(body) }, true);
    try {
      await send(payload);
      return null;
    } catch (err) {
      if (!(err instanceof ApiError) || !err.data.existing_client_id) throw err;
      if (confirm(`${err.message}\n\n¿Abrir su ficha?`)) {
        return clients.find((c) => c.id === err.data.existing_client_id) ?? null;
      }
      if (!confirm('¿Crear otro cliente de todos modos?')) throw err;
      await send({ ...payload, allow_duplicate: true });
      return null;
    }
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const pkg = packages.find((p) => String(p.id) === clientForm.package_id);
    const payload = {
      name: clientForm.name,
      phone: clientForm.phone,
      email: clientForm.email,
      color_tag: clientForm.color_tag,
      tag_label: clientForm.tag_label,
      package_id: pkg ? pkg.id : null,
      package_name: pkg ? pkg.name : '',
      total_amount: Number(clientForm.total_amount || 0),
      amount_paid: Number(clientForm.amount_paid || 0),
      session_date: clientForm.session_date,
      notes: clientForm.notes,
    };
    await runAction(async () => {
      if (editingClientId) {
        await apiFetch(`/api/admin/clients/${editingClientId}`, { method: 'PATCH', body: JSON.stringify(payload) }, true);
      } else {
        const existing = await createClient(payload);
        if (existing) {
          openEditClient(existing);
          return;
        }
      }
      setShowClientModal(false);
      setEditingClientId(null);
      await Promise.all([refreshClients(), refreshDashboard()]);
      showToast('success', editingClientId ? 'Cliente actualizado' : 'Cliente creado');
    });
  };

  const handleDeleteClient = async (id: number) => {
    if (!confirm('¿Eliminar este cliente y sus galerías?')) return;
    await runAction(async () => {
      await apiFetch(`/api/admin/clients/${id}`, { method: 'DELETE' }, true);
      if (selectedClient?.id === id) setSelectedClient(null);
      await Promise.all([refreshClients(), refreshGalleries(), refreshDashboard()]);
    }, 'Cliente eliminado');
  };

  const handleCreateGallery = async (payload: {
    title: string;
    client_id: number | null;
    event_date: string;
    access_pin: string;
    expires_value: number | null;
    expires_unit: ExpiryUnit;
    allow_download: boolean;
  }) => {
    await runAction(async () => {
      await apiFetch(
        '/api/admin/galleries',
        {
          method: 'POST',
          body: JSON.stringify({
            client_id: payload.client_id,
            title: payload.title,
            event_date: payload.event_date,
            allow_download: payload.allow_download,
            is_public: true,
            access_pin: payload.access_pin || null,
            expires_value: payload.expires_value,
            expires_unit: payload.expires_unit || null,
          }),
        },
        true
      );
      await Promise.all([refreshGalleries(), refreshDashboard()]);
    }, 'Galería creada');
  };

  const handleUpdateGalleryDownloads = async (galleryId: number, allowDownload: boolean) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/galleries/${galleryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ allow_download: allowDownload }),
      }, true);
      await refreshGalleries();
    }, allowDownload ? 'Descargas habilitadas' : 'Descargas deshabilitadas');
  };

  const handleUpdateGalleryExpiry = async (
    galleryId: number,
    expiresValue: number | null,
    expiresUnit: ExpiryUnit,
    clearExpiration = false
  ) => {
    await runAction(async () => {
      await apiFetch(
        `/api/admin/galleries/${galleryId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            expires_value: expiresValue,
            expires_unit: expiresUnit || null,
            clear_expiration: clearExpiration,
          }),
        },
        true
      );
      await refreshGalleries();
    }, clearExpiration ? 'Cronómetro eliminado' : 'Cronómetro actualizado');
  };

  const handleUpdateGalleryPin = async (galleryId: number, accessPin: string) => {
    await runAction(async () => {
      await apiFetch(
        `/api/admin/galleries/${galleryId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ access_pin: accessPin }),
        },
        true
      );
      await refreshGalleries();
    }, accessPin ? 'PIN actualizado' : 'PIN eliminado');
  };

  const handleToggleFeatured = async (photoId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/photos/${photoId}/toggle-featured`, { method: 'PATCH' }, true);
      await refreshGalleries();
    });
  };

  const handleDeletePhoto = async (photoId: number) => {
    if (!confirm('¿Eliminar esta foto de la galería?')) return;
    await runAction(async () => {
      await apiFetch(`/api/admin/photos/${photoId}`, { method: 'DELETE' }, true);
      await refreshGalleries();
    }, 'Foto eliminada');
  };

  const handleDeleteGallery = async (id: number) => {
    if (!confirm('¿Eliminar galería y todas sus fotos?')) return;
    await runAction(async () => {
      await apiFetch(`/api/admin/galleries/${id}`, { method: 'DELETE' }, true);
      await Promise.all([refreshGalleries(), refreshDashboard()]);
    }, 'Galería eliminada');
  };

  const handleConvertBooking = async (bookingId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/bookings/${bookingId}/convert`, { method: 'POST' }, true);
      await Promise.all([refreshBookings(), refreshClients(), refreshDashboard()]);
      setTab('clients');
    }, 'Solicitud convertida a cliente');
  };

  const handleEnsurePortfolio = async (): Promise<number> => {
    const gal = await apiFetch<Gallery>('/api/admin/portfolio/ensure', { method: 'POST' }, true);
    await refreshGalleries();
    return gal.id;
  };

  const handleSyncGalleryDrive = async (galleryId: number) => {
    await runAction(async () => {
      const res = await apiFetch<{ added: number; removed: number; total: number }>(
        `/api/admin/galleries/${galleryId}/sync-drive`,
        { method: 'POST' },
        true
      );
      await refreshGalleries();
      showToast('success', `Drive sincronizado: +${res.added} nuevas, -${res.removed} quitadas (${res.total} total)`);
    });
  };

  const handleToggleConvAi = async (convId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/conversations/${convId}/toggle-ai`, { method: 'PATCH' }, true);
      await refreshConversations();
    }, 'Estado de IA actualizado');
  };

  const handleManualReply = async (convId: number, message: string) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/conversations/${convId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      }, true);
      await refreshConversations();
    }, 'Respuesta enviada');
  };

  const handleRenameConversation = async (convId: number, name: string) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/conversations/${convId}/rename`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      }, true);
      await Promise.all([refreshConversations(), refreshClients()]);
    }, 'Nombre del contacto actualizado');
  };

  const handleSaveConversationClient = async (convId: number, name: string, phone: string) => {
    await runAction(async () => {
      const res = await apiFetch<{ already_existed: boolean; client_name: string }>(
        `/api/admin/conversations/${convId}/save-client`,
        { method: 'POST', body: JSON.stringify({ name, phone }) },
        true
      );
      await Promise.all([refreshConversations(), refreshClients(), refreshDashboard()]);
      if (res.already_existed) {
        showToast('success', `Vinculado a cliente existente: ${res.client_name}`);
      }
    }, 'Contacto guardado en Base de Datos');
  };

  const handleToggleArchive = async (convId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/conversations/${convId}/archive`, { method: 'PATCH' }, true);
      await refreshConversations();
    }, 'Estado de archivo actualizado');
  };

  const handleToggleStar = async (convId: number) => {
    await runAction(async () => {
      const res = await apiFetch<{ is_starred: boolean; exported_file: string | null }>(
        `/api/admin/conversations/${convId}/star`,
        { method: 'PATCH' },
        true
      );
      await Promise.all([refreshConversations(), refreshAutomations()]);
      if (res.is_starred && res.exported_file) {
        showToast('success', `Estrella ★ guardada y chat exportado (${res.exported_file})`);
      }
    });
  };

  const handleUpdateLabels = async (convId: number, labels: string[]) => {
    await runAction(async () => {
      await apiFetch(
        `/api/admin/conversations/${convId}/labels`,
        { method: 'PATCH', body: JSON.stringify({ labels }) },
        true
      );
      await Promise.all([refreshConversations(), refreshAutomations()]);
    }, 'Etiquetas actualizadas');
  };

  const handleDeleteConversation = async (convId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/conversations/${convId}`, { method: 'DELETE' }, true);
      await Promise.all([refreshConversations(), refreshDashboard()]);
    }, 'Chat eliminado permanentemente');
  };

  const handleResetAiTest = async () => {
    await runAction(async () => {
      await apiFetch('/api/admin/ai-test/reset', { method: 'POST' }, true);
      setAiTestLog([]);
    }, 'Chat de prueba reiniciado');
  };

  const openNewPackage = () => {
    setEditingPkgId(null);
    setPkgForm({ name: '', price: '', description: '', deliverables: '', is_popular: false, is_active: true });
    setShowPkgModal(true);
  };

  const openEditPackage = (p: Package) => {
    setEditingPkgId(p.id);
    setPkgForm({
      name: p.name,
      price: String(p.price),
      description: p.description || '',
      deliverables: p.deliverables || '',
      is_popular: Boolean(p.is_popular),
      is_active: p.is_active,
    });
    setShowPkgModal(true);
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: pkgForm.name,
      price: Number(pkgForm.price || 0),
      description: pkgForm.description,
      deliverables: pkgForm.deliverables,
      is_popular: pkgForm.is_popular,
      is_active: pkgForm.is_active,
    };
    await runAction(async () => {
      if (editingPkgId) {
        await apiFetch(`/api/admin/packages/${editingPkgId}`, { method: 'PATCH', body: JSON.stringify(payload) }, true);
      } else {
        await apiFetch('/api/admin/packages', { method: 'POST', body: JSON.stringify(payload) }, true);
      }
      setShowPkgModal(false);
      setEditingPkgId(null);
      await refreshPackages();
    }, editingPkgId ? 'Paquete actualizado' : 'Paquete creado');
  };

  const handleDeletePackage = async (id: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/packages/${id}`, { method: 'DELETE' }, true);
      await refreshPackages();
    }, 'Paquete eliminado');
  };

  const handleSimulateWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waSim.message.trim() || waLoading) return;
    setWaLoading(true);
    try {
      await runAction(async () => {
        await apiFetch(
          '/api/whatsapp/simulate',
          {
            method: 'POST',
            body: JSON.stringify(waSim),
          },
          true
        );
        setWaSim((s) => ({ ...s, message: '' }));
        await Promise.all([refreshConversations(), refreshDashboard()]);
      });
    } finally {
      setWaLoading(false);
    }
  };

  const handleSimulateInstagram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!igSim.message.trim() || igLoading) return;
    setIgLoading(true);
    try {
      await runAction(async () => {
        await apiFetch(
          '/api/instagram/simulate',
          {
            method: 'POST',
            body: JSON.stringify(igSim),
          },
          true
        );
        setIgSim((s) => ({ ...s, message: '' }));
        await Promise.all([refreshConversations(), refreshDashboard()]);
      });
    } finally {
      setIgLoading(false);
    }
  };

  const handleDraftReply = async (convId: number): Promise<string> => {
    const res = await apiFetch<{ draft: string }>(`/api/admin/conversations/${convId}/draft-reply`, { method: 'POST' }, true);
    return res.draft || '';
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      const updated = await apiFetch<AIConfigData>(
        '/api/admin/ai-config',
        {
          method: 'PUT',
          body: JSON.stringify({
            gemini_api_key: apiKeysDraft.gemini.trim() ? apiKeysDraft.gemini.trim() : null,
            deepseek_api_key: apiKeysDraft.deepseek.trim() ? apiKeysDraft.deepseek.trim() : null,
            claude_api_key: apiKeysDraft.claude.trim() ? apiKeysDraft.claude.trim() : null,
            openai_api_key: apiKeysDraft.openai.trim() ? apiKeysDraft.openai.trim() : null,
            openrouter_api_key: apiKeysDraft.openrouter.trim() ? apiKeysDraft.openrouter.trim() : null,
            gemini_model: aiCfg.gemini_model,
            deepseek_model: aiCfg.deepseek_model,
            claude_model: aiCfg.claude_model,
            openai_model: aiCfg.openai_model,
            openrouter_model: aiCfg.openrouter_model,
            provider_priority: aiCfg.provider_priority,
            ...Object.fromEntries(AI_SECTION_FIELDS.map((f) => [f.key, aiCfg[f.key]])),
          }),
        },
        true
      );
      setAiCfg(updated);
      setApiKeysDraft({ gemini: '', deepseek: '', claude: '', openai: '', openrouter: '' });
      setAiSaved(true);
      setTimeout(() => setAiSaved(false), 3000);
      await refreshDashboard();
    }, 'Entrenamiento guardado');
  };

  const handleRefreshAiStatus = async () => {
    setCheckingStatus(true);
    try {
      const st = await apiFetch<Record<string, ProviderStatusInfo>>('/api/admin/ai-status', {}, true);
      setProviderStatus(st);
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleApplyAiProviders = async () => {
    setApplyingAi(true);
    try {
      await runAction(async () => {
        const updated = await apiFetch<AIConfigData>(
          '/api/admin/ai-config',
          {
            method: 'PUT',
            body: JSON.stringify({
              gemini_api_key: apiKeysDraft.gemini.trim() ? apiKeysDraft.gemini.trim() : null,
              deepseek_api_key: apiKeysDraft.deepseek.trim() ? apiKeysDraft.deepseek.trim() : null,
              claude_api_key: apiKeysDraft.claude.trim() ? apiKeysDraft.claude.trim() : null,
              openai_api_key: apiKeysDraft.openai.trim() ? apiKeysDraft.openai.trim() : null,
              openrouter_api_key: apiKeysDraft.openrouter.trim() ? apiKeysDraft.openrouter.trim() : null,
              gemini_model: aiCfg.gemini_model,
              deepseek_model: aiCfg.deepseek_model,
              claude_model: aiCfg.claude_model,
              openai_model: aiCfg.openai_model,
              openrouter_model: aiCfg.openrouter_model,
              provider_priority: aiCfg.provider_priority,
            }),
          },
          true
        );
        setAiCfg(updated);
        setApiKeysDraft({ gemini: '', deepseek: '', claude: '', openai: '', openrouter: '' });
        const [st] = await Promise.all([
          apiFetch<Record<string, ProviderStatusInfo>>('/api/admin/ai-status', {}, true),
          refreshDashboard(),
        ]);
        setProviderStatus(st);
      }, 'Cambios aplicados y cuotas actualizadas');
    } finally {
      setApplyingAi(false);
    }
  };

  const handleQuickSaveAiRouting = async (patch: Partial<AIConfigData>) => {
    await runAction(async () => {
      const updated = await apiFetch<AIConfigData>(
        '/api/admin/ai-config',
        { method: 'PUT', body: JSON.stringify(patch) },
        true
      );
      setAiCfg(updated);
      await refreshDashboard();
    }, 'Prioridad / modelo actualizado');
  };

  const handleTestAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = aiTestMsg.trim();
    if (!text || aiTestLoading) return;
    setAiTestMsg('');
    setAiTestLog((prev) => [...prev, { role: 'user', content: text }]);
    setAiTestLoading(true);
    try {
      await runAction(async () => {
        const { session_id } = await apiFetch<{ session_id: string }>('/api/admin/ai-test/session', {}, true);
        const [res, ac] = await Promise.all([
          apiFetch<{ reply: string; using_fallback: boolean }>('/api/chat', {
            method: 'POST',
            body: JSON.stringify({ session_id, message: text }),
          }),
          apiFetch<AIConfigData>('/api/admin/ai-config', {}, true),
        ]);
        setAiCfg(ac);
        if (ac.cached_status) setProviderStatus(ac.cached_status);
        setAiTestLog((prev) => [...prev, { role: 'assistant', content: res.reply, fallback: res.using_fallback }]);
        await Promise.all([refreshConversations(), refreshDashboard()]);
      });
    } finally {
      setAiTestLoading(false);
    }
  };

  const openNewAppt = (presetDate?: string, personal = false) => {
    setEditingApptId(null);
    setApptForm({
      title: '',
      client_id: null,
      client_name: '',
      phone: '',
      package_name: '',
      date: presetDate || localDateInputValue(),
      time: '10:00',
      duration_minutes: 60,
      is_personal: personal,
      location: '',
      assigned_to: '',
      status: 'confirmada',
      notes: '',
    });
    setShowApptModal(true);
  };

  const openEditAppt = (a: Appointment) => {
    setEditingApptId(a.id);
    setApptForm({
      title: a.title,
      client_id: a.client_id,
      client_name: a.client_name || '',
      phone: a.phone || '',
      package_name: a.package_name || '',
      date: a.date,
      time: a.time || '10:00',
      duration_minutes: a.duration_minutes || 60,
      is_personal: Boolean(a.is_personal),
      location: a.location || '',
      assigned_to: a.assigned_to || '',
      status: a.status || 'confirmada',
      notes: a.notes || '',
    });
    setShowApptModal(true);
  };

  const handleSaveAppt = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      if (editingApptId) {
        await apiFetch(`/api/admin/appointments/${editingApptId}`, { method: 'PATCH', body: JSON.stringify(apptForm) }, true);
      } else {
        await apiFetch('/api/admin/appointments', { method: 'POST', body: JSON.stringify(apptForm) }, true);
      }
      setShowApptModal(false);
      setEditingApptId(null);
      await refreshAppointments();
    }, editingApptId ? 'Cita actualizada' : 'Cita agendada');
  };

  const handleDeleteAppt = async (id: number) => {
    if (!confirm('¿Eliminar esta cita de la agenda?')) return;
    await runAction(async () => {
      await apiFetch(`/api/admin/appointments/${id}`, { method: 'DELETE' }, true);
      await refreshAppointments();
    }, 'Cita eliminada');
  };

  const handleQuickApptStatus = async (id: number, status: string) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/appointments/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }, true);
      await refreshAppointments();
    }, `Estado cambiado a ${status}`);
  };

  const handleToggleWorkflow = async (wf: AutomationWorkflow) => {
    await runAction(async () => {
      await apiFetch(
        `/api/admin/automations/${wf.id}`,
        { method: 'PATCH', body: JSON.stringify({ is_active: !wf.is_active }) },
        true
      );
      await refreshAutomations();
    });
  };

  const handleToggleNode = async (wf: AutomationWorkflow, nodeId: string) => {
    const updatedNodes = wf.nodes.map((n) => (n.id === nodeId ? { ...n, enabled: !n.enabled } : n));
    await runAction(async () => {
      await apiFetch(
        `/api/admin/automations/${wf.id}`,
        { method: 'PATCH', body: JSON.stringify({ nodes: updatedNodes }) },
        true
      );
      await refreshAutomations();
    });
  };

  const handleUpdateNodeConfig = async (wf: AutomationWorkflow, nodeId: string, key: string, value: string) => {
    const updatedNodes = wf.nodes.map((n) =>
      n.id === nodeId ? { ...n, config: { ...n.config, [key]: value } } : n
    );
    await runAction(async () => {
      await apiFetch(
        `/api/admin/automations/${wf.id}`,
        { method: 'PATCH', body: JSON.stringify({ nodes: updatedNodes }) },
        true
      );
      await refreshAutomations();
    });
  };

  const handleTestAutomation = async (workflowId?: number) => {
    setAutoTesting(true);
    try {
      await runAction(async () => {
        const qs = workflowId ? `?workflow_id=${workflowId}` : '';
        const data = await apiFetch<{ executed: { workflow: string; summary: string }[] }>(
          `/api/admin/automations/test${qs}`, { method: 'POST' }, true);
        const lines = data.executed.map((r) => `${r.workflow}: ${r.summary}`);
        alert(`Prueba: no se creó ni se envió nada.\n\n${lines.join('\n\n') || 'No hay flujos activos para probar.'}`);
      });
    } finally {
      setAutoTesting(false);
    }
  };

  const handleCreateWorkflow = async (payload: { name: string; description: string; trigger_type: string }) => {
    await runAction(async () => {
      await apiFetch(
        '/api/admin/automations',
        { method: 'POST', body: JSON.stringify({ ...payload, is_active: false, nodes: [] }) },
        true
      );
      await refreshAutomations();
    }, 'Automatización creada');
  };

  const handleDeleteWorkflow = async (wfId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/automations/${wfId}`, { method: 'DELETE' }, true);
      await refreshAutomations();
    }, 'Automatización eliminada');
  };

  const handleUpdateWorkflowNodes = async (wf: AutomationWorkflow, nodes: AutomationWorkflow['nodes']) => {
    await runAction(async () => {
      await apiFetch(
        `/api/admin/automations/${wf.id}`,
        { method: 'PATCH', body: JSON.stringify({ nodes }) },
        true
      );
      await refreshAutomations();
    }, 'Flujo actualizado');
  };

  const handleSaveDriveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await apiFetch<DriveConfigData>(
      '/api/admin/drive-config',
      {
        method: 'PUT',
        body: JSON.stringify({
          client_id: driveCfg.client_id,
          client_secret: driveSecret.trim() ? driveSecret.trim() : null,
          root_folder_id: driveCfg.root_folder_id,
          enabled: driveCfg.enabled,
        }),
      },
      true
    );
    setDriveCfg(updated);
    setDriveSecret('');
    setDriveSaved(true);
    setTimeout(() => setDriveSaved(false), 3000);
  };

  const handleConnectDrive = async () => {
    try {
      const res = await apiFetch<{ auth_url: string }>('/api/admin/drive/auth-url', {}, true);
      window.open(res.auth_url, '_blank', 'width=540,height=650');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Guarda primero el Client ID y Client Secret');
    }
  };

  const handleConnectGmail = async () => {
    try {
      const res = await apiFetch<{ auth_url: string }>('/api/admin/email/gmail/auth-url', {}, true);
      window.open(res.auth_url, '_blank', 'width=540,height=700');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo iniciar la autorización de Gmail');
    }
  };

  const handleDisconnectGmail = async () => {
    await runAction(async () => {
      await apiFetch('/api/admin/email/gmail/disconnect', { method: 'POST' }, true);
      const updated = await apiFetch<EmailConfigData>('/api/admin/email-config', {}, true);
      setEmailCfg(updated);
    }, 'Cuenta Gmail desconectada');
  };

  const handleDisconnectDrive = async () => {
    await apiFetch('/api/admin/drive/disconnect', { method: 'POST' }, true);
    loadAll();
  };

  const handleSaveEmailConfig = async (appPassword: string) => {
    await runAction(async () => {
      const updated = await apiFetch<EmailConfigData>(
        '/api/admin/email-config',
        {
          method: 'PUT',
          body: JSON.stringify({
            smtp_host: emailCfg.smtp_host,
            smtp_port: emailCfg.smtp_port,
            sender_name: emailCfg.sender_name,
            sender_email: emailCfg.sender_email,
            app_password: appPassword.trim() ? appPassword.trim() : null,
            service_policies: emailCfg.service_policies,
            enabled: true,
          }),
        },
        true
      );
      setEmailCfg(updated);
      await refreshDashboard();
    }, 'Configuración de correo guardada');
  };

  const handleSaveMessageContent = async () => {
    setSavingMessageContent(true);
    try {
      const saved = await apiFetch<MessageContentSettingsData>('/api/admin/message-content-settings', {
        method: 'PUT', body: JSON.stringify(messageContent),
      }, true);
      setMessageContent(saved);
      setMessageContentSaved(true);
      window.setTimeout(() => setMessageContentSaved(false), 3000);
      showToast('success', 'Mensajes predeterminados guardados');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'No se pudieron guardar los mensajes');
    } finally { setSavingMessageContent(false); }
  };

  const saveSiteContent = async (content: SiteContentData) => {
    await runAction(async () => {
      const saved = await apiFetch<SiteContentData>('/api/admin/site-settings', {
        method: 'PUT', body: JSON.stringify(content),
      }, true);
      setSiteSettings(saved);
      setSiteSettingsDraft(saved);
      document.title = standaloneChat ? `Bandeja | ${saved.studio_name}` : `Panel de administración | ${saved.studio_name}`;
    }, 'Contenido web guardado');
  };

  const handleTestEmail = async () => {
    await runAction(async () => {
      await apiFetch('/api/admin/emails/test', { method: 'POST' }, true);
      setEmailLogs(await apiFetch<EmailLog[]>('/api/admin/emails/logs', {}, true));
    }, 'Correo de prueba enviado');
  };

  const handleSendEmail = async (payload: {
    to_email: string;
    to_name: string;
    client_id: number | null;
    subject: string;
    body: string;
    template_used: string;
  }) => {
    await runAction(async () => {
      await apiFetch('/api/admin/emails/send', { method: 'POST', body: JSON.stringify(payload) }, true);
      setEmailLogs(await apiFetch<EmailLog[]>('/api/admin/emails/logs', {}, true));
    }, 'Correo enviado al cliente');
  };

  if (standaloneChat && token && !passkeyConfigLoaded) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-5 text-zinc-100" aria-live="polite">
        <p className="text-sm text-zinc-400">Preparando la bandeja…</p>
      </main>
    );
  }

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl"
        >
          <div className="mb-6 text-center">
            <Camera className="mx-auto mb-3 h-8 w-8 text-amber-400" />
            <h1 className="text-xl font-bold text-white">Panel del Estudio</h1>
            <p className="mt-1 text-xs text-zinc-400">Ingresa tu contraseña de administrador.</p>
          </div>
          <input
            type="password"
            autoComplete="current-password"
            aria-label="Contraseña de administrador"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Contraseña"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
          {loginError && <p className="mt-2 text-xs text-red-400">{loginError}</p>}
          <button
            type="submit"
            className="mt-4 w-full rounded-xl bg-amber-400 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
          >
            Entrar al Panel
          </button>
          {passkeyConfig.registered && <button type="button" onClick={loginWithPasskey} disabled={passkeyBusy} className="mt-3 w-full rounded-xl border border-zinc-700 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60">
            {passkeyBusy ? 'Verificando…' : 'Entrar con Face ID / passkey'}
          </button>}
          <Link to="/" className="mt-4 block text-center text-xs text-zinc-400 hover:text-white">
            ← Volver a la web pública
          </Link>
        </form>
      </div>
    );
  }

  if (standaloneChat && passkeyConfigLoaded && passkeyConfig.registered && passkeyConfig.require_on_app_open && !appPasskeyUnlocked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-5 text-zinc-100">
        <section className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900 p-8 text-center shadow-2xl">
          <Camera className="mx-auto mb-4 h-9 w-9 text-amber-400" />
          <h1 className="text-xl font-bold">Desbloquear bandeja</h1>
          <p className="mt-2 text-sm text-zinc-400">Confirma tu identidad con Face ID o la llave de acceso para abrir la app.</p>
          {loginError && <p role="alert" className="mt-4 text-sm text-red-400">{loginError}</p>}
          <button type="button" onClick={loginWithPasskey} disabled={passkeyBusy} className="mt-6 w-full rounded-xl bg-amber-400 px-4 py-3 text-sm font-semibold text-zinc-950 disabled:opacity-60">
            {passkeyBusy ? 'Verificando…' : 'Desbloquear con Face ID'}
          </button>
        </section>
      </main>
    );
  }

  const navGroups: { title: string; items: { id: Tab; label: string; icon: typeof Users; badge?: number }[] }[] = [
    { title: 'Inicio', items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
    {
      title: 'Ventas',
      items: [
        { id: 'bookings', label: 'Solicitudes', icon: Inbox, badge: stats?.bookings_new_count || undefined },
        { id: 'clients', label: 'Clientes', icon: Users, badge: stats?.clients_count },
        { id: 'agenda', label: 'Agenda', icon: Calendar, badge: appointments.length || undefined },
      ],
    },
    {
      title: 'Bandeja',
      items: [
        { id: 'chats', label: 'Bandeja', icon: MessageSquare, badge: stats?.conversations_count },
        { id: 'emails', label: 'Correos', icon: Mail },
      ],
    },
    {
      title: 'Contenido',
      items: [
        { id: 'website', label: 'Web principal', icon: BookOpen },
        { id: 'packages', label: 'Paquetes', icon: PackageIcon },
        { id: 'galleries', label: 'Galerías', icon: ImageIcon, badge: stats?.galleries_count },
      ],
    },
    {
      title: 'IA',
      items: [
        { id: 'ai', label: 'Entrenar IA', icon: Sparkles },
        { id: 'messages', label: 'Mensajes y respuestas', icon: MessageSquare },
        { id: 'automations', label: 'Automatizaciones', icon: Workflow },
        { id: 'settings', label: 'Seguridad de la app', icon: Settings },
      ],
    },
  ];

  const activeMeta: Record<Tab, { title: string; subtitle: string }> = {
    dashboard: { title: 'Dashboard', subtitle: 'Resumen de actividad y tareas que requieren atención' },
    settings: { title: 'Seguridad de la app', subtitle: 'Opciones de acceso de la aplicación instalada' },
    website: { title: 'Web principal', subtitle: 'Edita la portada, Sobre nosotros, blog, FAQ y datos públicos' },
    clients: { title: 'Clientes & CRM', subtitle: 'Fichas, pagos, galerías vinculadas e historial de conversaciones' },
    agenda: { title: 'Agenda de Sesiones', subtitle: 'Disponibilidad sincronizada con el asistente virtual' },
    galleries: { title: 'Galerías Privadas', subtitle: 'Entrega de fotos, Google Drive y cronómetros de expiración' },
    bookings: { title: 'Solicitudes y Ventas', subtitle: 'Consultas entrantes desde la web listas para convertir a clientes' },
    packages: { title: 'Paquetes y Precios', subtitle: 'Planes visibles en la web y usados por el chatbot para cotizar' },
    chats: { title: 'Bandeja', subtitle: 'Simulador local e historial unificado de conversaciones' },
    emails: { title: 'Correos Electrónicos', subtitle: 'Envía enlaces de galerías, seguimientos y políticas desde otro Gmail' },
    messages: { title: 'Mensajes y respuestas', subtitle: 'Plantillas automáticas de correo e instrucciones de respuesta del asistente' },
    ai: { title: 'Entrenamiento del Asistente IA', subtitle: 'Personalidad, flujo de venta, FAQ y ejemplos reales' },
    automations: { title: 'Automatizaciones', subtitle: 'Flujos automáticos al confirmar reservas o ventas' },
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 shadow-lg shadow-amber-400/20">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <p className="max-w-36 truncate text-sm font-bold tracking-tight text-white">{siteSettings.studio_name || 'Studio Admin'}</p>
              <p className="text-[11px] text-zinc-400">Panel de Control</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Cerrar menú del panel"
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Secciones del panel de administración" className="space-y-5">
          {navGroups.map((group) => (
            <div key={group.title}>
              <p className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
                        active
                          ? 'bg-amber-400 text-zinc-950 shadow-sm'
                          : 'text-zinc-300 hover:bg-zinc-800/70 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            active
                              ? 'bg-zinc-950/15 text-zinc-950'
                              : item.id === 'bookings'
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-3 border-t border-zinc-800/80 pt-4">
        <div className="space-y-1.5 rounded-xl bg-zinc-950/80 p-3 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Gemini IA</span>
            <span className={stats?.gemini_configured ? 'font-medium text-emerald-400' : 'text-amber-400'}>
              {stats?.gemini_configured ? '● Activo' : '● Modo local'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Google Drive</span>
            <span className={driveCfg.connected ? 'font-medium text-emerald-400' : 'text-zinc-500'}>
              {driveCfg.connected ? '● Conectado' : '● Local'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">WhatsApp</span>
            <span className={stats?.whatsapp_configured ? 'font-medium text-emerald-400' : 'text-zinc-500'}>
              {stats?.whatsapp_configured ? '● Conectado' : '● Simulador'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Instagram</span>
            <span className={stats?.instagram_configured ? 'font-medium text-pink-400' : 'text-zinc-500'}>
              {stats?.instagram_configured ? '● Conectado' : '● Simulador'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Web
          </Link>
          <button
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-400 hover:bg-red-500/10 hover:text-red-300"
          >
            <LogOut className="h-3.5 w-3.5" /> Salir
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`flex bg-zinc-950 text-zinc-100 ${standaloneChat || tab === 'chats' ? 'h-screen h-[100dvh] overflow-hidden' : 'min-h-screen'}`}>
      {/* Desktop Sidebar */}
      {!standaloneChat && <aside className="sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r border-zinc-800/80 bg-zinc-900/60 lg:block">
        {renderSidebarContent()}
      </aside>}

      {/* Mobile Sidebar Drawer */}
      {!standaloneChat && mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div aria-hidden="true" className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <aside id="admin-mobile-nav" className="relative z-10 h-full w-60 overflow-y-auto border-r border-zinc-800 bg-zinc-900">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className={`flex min-w-0 flex-1 flex-col overflow-x-clip ${standaloneChat || tab === 'chats' ? 'min-h-0' : ''}`}>
        <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            {standaloneChat ? (
              <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-bold text-white">Bandeja de administración</h1>
                  <p className="truncate text-[10px] text-zinc-400">Agrega esta bandeja a inicio desde el menú del navegador.</p>
                </div>
                <a href="/admin?tab=chats" className="shrink-0 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800">Panel completo</a>
                {token && !(passkeyConfig.registered && passkeyConfig.require_on_app_open) && <button type="button" onClick={configureFaceId} disabled={passkeyBusy} className="shrink-0 rounded-lg border border-amber-500/50 bg-amber-400 px-2.5 py-1.5 text-xs font-semibold text-zinc-950 disabled:opacity-60">{passkeyBusy ? 'Configurando…' : passkeyConfig.registered ? 'Activar Face ID' : 'Configurar Face ID'}</button>}
                {token && passkeyConfig.registered && passkeyConfig.require_on_app_open && <span className="shrink-0 text-[10px] text-emerald-300">Face ID activo</span>}
              </div>
            ) : <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú del panel"
                aria-controls="admin-mobile-nav"
                aria-expanded={mobileMenuOpen}
                className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:bg-zinc-800 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-base font-bold text-white sm:text-lg">{activeMeta[tab].title}</h1>
                <p className="hidden text-xs text-zinc-400 sm:block">{activeMeta[tab].subtitle}</p>
              </div>
            </div>}

            {!standaloneChat && stats && (
              <div className="hidden items-center gap-4 text-xs md:flex">
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/70 px-3 py-1.5">
                  <span className="text-zinc-500">Ingresos: </span>
                  <span className="font-bold text-emerald-400">${stats.total_revenue.toLocaleString()}</span>
                </div>
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/70 px-3 py-1.5">
                  <span className="text-zinc-500">Clientes: </span>
                  <span className="font-bold text-white">{stats.clients_count}</span>
                </div>
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/70 px-3 py-1.5">
                  <span className="text-zinc-500">Galerías: </span>
                  <span className="font-bold text-white">{stats.galleries_count}</span>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className={`mx-auto w-full flex-1 ${standaloneChat || tab === 'chats' ? 'min-h-0 overflow-hidden p-0' : tab === 'emails' || tab === 'ai' ? 'max-w-[1600px] px-5 py-6' : 'max-w-6xl px-5 py-6'}`}>

        {tab === 'dashboard' && <DashboardTab
          clients={clients} bookings={bookings} conversations={conversations} appointments={appointments}
          galleries={galleries} automationRuns={automationRuns} stats={stats} studioName={siteSettings.studio_name}
          onNavigate={setTab}
        />}

        {tab === 'settings' && (
          <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
            <h2 className="font-bold text-white">Seguridad de la app</h2>
            <p className="mt-1 text-sm text-zinc-400">Configura Face ID (o el método biométrico del dispositivo) al abrir la app instalada.</p>
            {passkeyConfig.registered && passkeyConfig.require_on_app_open ? <p className="mt-3 text-sm text-emerald-300">Face ID se solicitará al abrir la app.</p> : <button disabled={!isStandaloneAppDisplayMode() || passkeyBusy} onClick={configureFaceId} className="mt-3 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">{passkeyBusy?'Configurando…':'Activar Face ID'}</button>}
          </section>
        )}

        {tab === 'settings' && <PasswordPanel />}
        {tab === 'settings' && <UpdatePanel />}

        {tab === 'website' && <WebsiteContentTab content={siteSettingsDraft} onSave={saveSiteContent} galleries={galleries} />}

        {/* TAB: CLIENTS */}
        {tab === 'clients' && (
          <ClientsTab
            clients={clients}
            selectedClient={selectedClient}
            onSelectClient={setSelectedClient}
            onNewClient={openNewClient}
            onEditClient={openEditClient}
            onDeleteClient={handleDeleteClient}
            copiedSlug={copiedSlug}
            onCopyGalleryLink={copyGalleryLink}
          />
        )}

        {/* TAB: AGENDA INTERNA */}
        {tab === 'agenda' && (
          <AgendaTab
            appointments={appointments}
            onNewAppt={openNewAppt}
            onEditAppt={openEditAppt}
            onDeleteAppt={handleDeleteAppt}
            onQuickStatus={handleQuickApptStatus}
            onImportComplete={refreshAppointments}
          />
        )}

        {/* TAB: AUTOMATIONS */}
        {tab === 'automations' && (
          <AutomationsTab
            workflows={workflows}
            automationRuns={automationRuns}
            colorOptions={COLOR_OPTIONS}
            messageTemplates={messageContent.email_templates}
            autoTesting={autoTesting}
            onToggleWorkflow={handleToggleWorkflow}
            onTestAutomation={handleTestAutomation}
            onToggleNode={handleToggleNode}
            onUpdateNodeConfig={handleUpdateNodeConfig}
            onCreateWorkflow={handleCreateWorkflow}
            onDeleteWorkflow={handleDeleteWorkflow}
            onUpdateWorkflowNodes={handleUpdateWorkflowNodes}
          />
        )}

        {/* TAB: GALLERIES */}
        {tab === 'galleries' && (
          <GalleriesTab
            galleries={galleries}
            clients={clients}
            driveCfg={driveCfg}
            setDriveCfg={setDriveCfg}
            driveSecret={driveSecret}
            setDriveSecret={setDriveSecret}
            driveSaved={driveSaved}
            onSaveDriveConfig={handleSaveDriveConfig}
            onConnectDrive={handleConnectDrive}
            onDisconnectDrive={handleDisconnectDrive}
            onCreateGallery={handleCreateGallery}
            onUpdateGalleryDownloads={handleUpdateGalleryDownloads}
            onUpdateGalleryExpiry={handleUpdateGalleryExpiry}
            onUpdateGalleryPin={handleUpdateGalleryPin}
            onEnsurePortfolio={handleEnsurePortfolio}
            onSyncGalleryDrive={handleSyncGalleryDrive}
            onRefresh={refreshGalleries}
            onToggleFeatured={handleToggleFeatured}
            onDeletePhoto={handleDeletePhoto}
            onDeleteGallery={handleDeleteGallery}
            copiedSlug={copiedSlug}
            onCopyLink={copyGalleryLink}
          />
        )}

        {/* TAB: BOOKINGS */}
        {tab === 'bookings' && (
          <BookingsTab bookings={bookings} onConvertBooking={handleConvertBooking} />
        )}

        {/* TAB: PACKAGES */}
        {tab === 'packages' && (
          <PackagesTab
            packages={packages}
            onNewPackage={openNewPackage}
            onEditPackage={openEditPackage}
            onDeletePackage={handleDeletePackage}
          />
        )}

        {/* TAB: CHATS & WHATSAPP */}
        {tab === 'chats' && (
          <ChatsTab
            standalone={standaloneChat}
            fullSpace={!standaloneChat}
            conversations={conversations}
            waSim={waSim}
            setWaSim={setWaSim}
            waLoading={waLoading}
            onSimulateWhatsApp={handleSimulateWhatsApp}
            igSim={igSim}
            setIgSim={setIgSim}
            igLoading={igLoading}
            onSimulateInstagram={handleSimulateInstagram}
            onToggleAi={handleToggleConvAi}
            onManualReply={handleManualReply}
            onDraftReply={handleDraftReply}
            onRenameConversation={handleRenameConversation}
            onSaveConversationClient={handleSaveConversationClient}
            onToggleArchive={handleToggleArchive}
            onToggleStar={handleToggleStar}
            onUpdateLabels={handleUpdateLabels}
            onDeleteConversation={handleDeleteConversation}
          />
        )}

        {/* TAB: EMAILS */}
        {tab === 'emails' && (
          <EmailsTab
            clients={clients}
            emailCfg={emailCfg}
            setEmailCfg={setEmailCfg}
            emailLogs={emailLogs}
            messageSettings={messageContent}
            onSaveEmailConfig={handleSaveEmailConfig}
            onTestEmail={handleTestEmail}
            onConnectGmail={handleConnectGmail}
            onDisconnectGmail={handleDisconnectGmail}
            onSendEmail={handleSendEmail}
          />
        )}

        {tab === 'messages' && <MessageContentTab
          settings={messageContent}
          setSettings={setMessageContent}
          onSave={handleSaveMessageContent}
          saving={savingMessageContent}
          saved={messageContentSaved}
        />}

        {/* TAB: ENTRAIN AI */}
        {tab === 'ai' && (
          <AiTrainingTab
            aiCfg={aiCfg}
            setAiCfg={setAiCfg}
            apiKeysDraft={apiKeysDraft}
            setApiKeysDraft={setApiKeysDraft}
            providerStatus={providerStatus}
            checkingStatus={checkingStatus}
            applyingAi={applyingAi}
            onRefreshStatus={handleRefreshAiStatus}
            onApplyAiProviders={handleApplyAiProviders}
            onQuickSaveRouting={handleQuickSaveAiRouting}
            aiSaved={aiSaved}
            onSaveAiConfig={handleSaveAiConfig}
            aiTestMsg={aiTestMsg}
            setAiTestMsg={setAiTestMsg}
            aiTestLog={aiTestLog}
            aiTestLoading={aiTestLoading}
            onTestAi={handleTestAi}
            onResetAiTest={handleResetAiTest}
          />
        )}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed right-5 bottom-5 z-[60] flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-2xl backdrop-blur-md ${
            toast.type === 'error'
              ? 'border-red-500/40 bg-red-950/90 text-red-200'
              : 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Modal: Client (Create / Edit) */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleSaveClient}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900 p-6"
          >
            <h2 className="text-lg font-bold text-white">
              {editingClientId ? 'Editar Cliente' : 'Nuevo Cliente'}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="text"
                value={clientForm.name}
                onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })}
                placeholder="Nombre completo *"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                value={clientForm.phone}
                onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                placeholder="Teléfono / WhatsApp"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="email"
                value={clientForm.email}
                onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                placeholder="Correo"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="date"
                value={clientForm.session_date}
                onChange={(e) => setClientForm({ ...clientForm, session_date: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <select
                value={clientForm.package_id}
                onChange={(e) => {
                  const pkg = packages.find((p) => String(p.id) === e.target.value);
                  setClientForm({
                    ...clientForm,
                    package_id: e.target.value,
                    total_amount: pkg ? String(pkg.price) : clientForm.total_amount,
                    amount_paid: pkg ? String(pkg.price) : clientForm.amount_paid,
                  });
                }}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="">Paquete comprado</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={clientForm.amount_paid}
                  onChange={(e) => setClientForm({ ...clientForm, amount_paid: e.target.value })}
                  placeholder="Abonado ($)"
                  title="Monto abonado"
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
                <input
                  type="number"
                  value={clientForm.total_amount}
                  onChange={(e) => setClientForm({ ...clientForm, total_amount: e.target.value })}
                  placeholder="Total ($)"
                  title="Precio total del servicio"
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-zinc-400">Etiqueta de color:</span>
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setClientForm({ ...clientForm, color_tag: c.hex })}
                  className={`h-6 w-6 rounded-full border-2 ${
                    clientForm.color_tag === c.hex ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.name}
                />
              ))}
              <input
                type="text"
                value={clientForm.tag_label}
                onChange={(e) => setClientForm({ ...clientForm, tag_label: e.target.value })}
                placeholder="Texto etiqueta (ej. Boda VIP)"
                className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white"
              />
            </div>

            <textarea
              rows={2}
              value={clientForm.notes}
              onChange={(e) => setClientForm({ ...clientForm, notes: e.target.value })}
              placeholder="Notas adicionales..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClientModal(false)}
                className="rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950"
              >
                {editingClientId ? 'Actualizar Cliente' : 'Guardar Cliente'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Package (Create / Edit) */}
      {showPkgModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleSavePackage}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900 p-6"
          >
            <h2 className="text-lg font-bold text-white">
              {editingPkgId ? 'Editar Paquete' : 'Nuevo Paquete'}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="text"
                value={pkgForm.name}
                onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })}
                placeholder="Nombre del paquete *"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <input
                required
                type="number"
                value={pkgForm.price}
                onChange={(e) => setPkgForm({ ...pkgForm, price: e.target.value })}
                placeholder="Precio *"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <textarea
              rows={2}
              value={pkgForm.description}
              onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })}
              placeholder="Descripción breve (ej. Ideal para retratos en estudio o exterior)"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
            <textarea
              rows={2}
              value={pkgForm.deliverables}
              onChange={(e) => setPkgForm({ ...pkgForm, deliverables: e.target.value })}
              placeholder="Qué incluye (separado por comas)"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={pkgForm.is_popular}
                onChange={(e) => setPkgForm({ ...pkgForm, is_popular: e.target.checked })}
                className="rounded border-zinc-700 bg-zinc-950"
              />
              Destacar como "Más elegido" en la web pública
            </label>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={pkgForm.is_active}
                onChange={(e) => setPkgForm({ ...pkgForm, is_active: e.target.checked })}
                className="rounded border-zinc-700 bg-zinc-950"
              />
              Paquete activo (visible en la web y disponible para el chatbot)
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPkgModal(false)}
                className="rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950"
              >
                {editingPkgId ? 'Actualizar Paquete' : 'Guardar Paquete'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Appointment (Create / Edit) */}
      {showApptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleSaveAppt}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900 p-6"
          >
            <h2 className="text-lg font-bold text-white">
              {editingApptId ? 'Editar Cita' : 'Nueva Cita en Agenda'}
            </h2>
            <label className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-200">
              <input type="checkbox" checked={apptForm.is_personal} onChange={(e) => setApptForm({ ...apptForm, is_personal: e.target.checked, client_id: e.target.checked ? null : apptForm.client_id })} /> Bloqueo / evento personal (no requiere cliente)
            </label>
            <input
              required
              type="text"
              value={apptForm.title}
              onChange={(e) => setApptForm({ ...apptForm, title: e.target.value })}
              placeholder="Título (ej. Sesión Retrato - Sofía) *"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              {!apptForm.is_personal && <select required value={apptForm.client_id ?? ''} onChange={(e) => {
                const client = clients.find((c) => c.id === Number(e.target.value));
                setApptForm({ ...apptForm, client_id: client?.id ?? null, client_name: client?.name ?? '', phone: client?.phone ?? '', package_name: client?.package_name ?? '' });
              }} className="col-span-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
                <option value="">Selecciona un cliente registrado *</option>
                {clients.map((client) => <option key={client.id} value={client.id}>{client.name} · {client.phone || client.email || 'sin teléfono'}</option>)}
              </select>}
              {!apptForm.is_personal && <p className="col-span-2 -mt-2 text-xs text-zinc-500">Teléfono y paquete se completan con la ficha del cliente.</p>}
              <input
                required
                type="date"
                value={apptForm.date}
                onChange={(e) => setApptForm({ ...apptForm, date: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="time"
                value={apptForm.time}
                onChange={(e) => setApptForm({ ...apptForm, time: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <label className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-300">Duración
                <select value={apptForm.duration_minutes} onChange={(e) => setApptForm({ ...apptForm, duration_minutes: Number(e.target.value) })} className="min-w-0 flex-1 bg-transparent text-sm text-white">
                  {[30, 45, 60, 90, 120, 180, 240].map((minutes) => <option key={minutes} value={minutes} className="bg-zinc-900">{minutes < 60 ? `${minutes} min` : `${minutes / 60} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`}</option>)}
                </select>
              </label>
              <input
                type="text"
                value={apptForm.package_name}
                onChange={(e) => setApptForm({ ...apptForm, package_name: e.target.value })}
                placeholder="Paquete"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <select
                value={apptForm.status}
                onChange={(e) => setApptForm({ ...apptForm, status: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="pendiente">Pendiente</option>
                <option value="confirmada">Confirmada</option>
                <option value="completada">Completada</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>
            <input
              type="text"
              value={apptForm.location}
              onChange={(e) => setApptForm({ ...apptForm, location: e.target.value })}
              placeholder="Ubicación / Estudio / Dirección"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              value={apptForm.assigned_to}
              onChange={(e) => setApptForm({ ...apptForm, assigned_to: e.target.value })}
              placeholder="Empleado / fotógrafo asignado (opcional)"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
            <textarea
              rows={2}
              value={apptForm.notes}
              onChange={(e) => setApptForm({ ...apptForm, notes: e.target.value })}
              placeholder="Notas..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowApptModal(false)}
                className="rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950"
              >
                {editingApptId ? 'Actualizar Cita' : 'Guardar Cita'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
