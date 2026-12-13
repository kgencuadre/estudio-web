import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, FileText, Mail, Send, Settings2, Sparkles } from 'lucide-react';
import type { Client, EmailConfigData, EmailLog, MessageContentSettingsData } from '../../types';
import { t } from '../../lib/terms';

interface EmailsTabProps {
  clients: Client[];
  emailCfg: EmailConfigData;
  setEmailCfg: React.Dispatch<React.SetStateAction<EmailConfigData>>;
  emailLogs: EmailLog[];
  messageSettings: MessageContentSettingsData;
  onSaveEmailConfig: (appPassword: string) => Promise<void>;
  onTestEmail: (appPassword: string) => Promise<void>;
  onConnectGmail: () => Promise<void>;
  onDisconnectGmail: () => Promise<void>;
  onSendEmail: (payload: {
    to_email: string;
    to_name: string;
    client_id: number | null;
    subject: string;
    body: string;
    template_used: string;
  }) => Promise<void>;
}

export function EmailsTab({
  clients,
  emailCfg,
  setEmailCfg,
  emailLogs,
  messageSettings,
  onSaveEmailConfig,
  onTestEmail,
  onConnectGmail,
  onDisconnectGmail,
  onSendEmail,
}: EmailsTabProps) {
  const [configOpen, setConfigOpen] = useState(!emailCfg.sender_email || !emailCfg.has_app_password);
  const [appPassword, setAppPassword] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);
  const [testing, setTesting] = useState(false);

  const [selectedClientId, setSelectedClientId] = useState('');
  const [toEmail, setToEmail] = useState('');
  const [toName, setToName] = useState('');
  const [templateUsed, setTemplateUsed] = useState('gallery_link');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const applyTemplate = (tpl: string, clientObj?: Client | null) => {
    setTemplateUsed(tpl);
    const c = clientObj ?? clients.find((item) => String(item.id) === selectedClientId) ?? null;
    const name = c?.name || toName || 'hola';
    const firstName = name.split(' ')[0];
    const gallery = c?.galleries?.[0];
    const galleryUrl = gallery ? `${window.location.origin}/cliente/galeria/${gallery.slug}` : `${window.location.origin}/cliente/galeria/TU-GALERIA`;
    const pinLine = gallery?.has_pin && gallery.access_pin ? `\nPIN de acceso: ${gallery.access_pin}` : '';
    const templateKey = tpl === 'custom' ? null : tpl;
    const template = templateKey ? messageSettings.email_templates[templateKey] : null;
    if (template) {
      const values: Record<string, string> = {
        name,
        first_name: firstName,
        studio_name: emailCfg.sender_name,
        package_name: c?.package_name || t('{Cita}'),
        date: c?.session_date || 'por confirmar',
        time: '',
        duration: '60',
        amount: c?.total_amount ? String(c.total_amount) : '',
        notes: c?.notes || '',
        policies: emailCfg.service_policies || '',
        gallery_url: galleryUrl,
        gallery_pin: pinLine.trim(),
      };
      const render = (text: string) => Object.entries(values).reduce((result, [key, value]) => result.replaceAll(`{${key}}`, value), text);
      setSubject(render(template.subject));
      setBody(render(template.body));
    } else {
      setSubject('');
      setBody('');
    }
  };

  const handleSelectClient = (cid: string) => {
    setSelectedClientId(cid);
    const c = clients.find((item) => String(item.id) === cid);
    if (c) {
      setToEmail(c.email || '');
      setToName(c.name || '');
      applyTemplate(templateUsed, c);
    }
  };

  const handleSaveCfg = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      await onSaveEmailConfig(appPassword);
      setAppPassword('');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toEmail.trim() || !subject.trim() || !body.trim()) return;
    setSending(true);
    try {
      await onSendEmail({
        to_email: toEmail,
        to_name: toName,
        client_id: selectedClientId ? Number(selectedClientId) : null,
        subject,
        body,
        template_used: templateUsed,
      });
      setSubject('');
      setBody('');
    } finally {
      setSending(false);
    }
  };

  const isConfigured = Boolean(emailCfg.sender_email && (emailCfg.gmail_connected || emailCfg.has_app_password));

  return (
    <div className="space-y-6">
      {/* SMTP Config Card */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70">
        <button
          type="button"
          onClick={() => setConfigOpen((v) => !v)}
          className="min-h-11 flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left"
        >
          <div className="flex items-center gap-2.5">
            <Settings2 className={`h-5 w-5 ${isConfigured ? 'text-emerald-400' : 'text-amber-400'}`} />
            <div>
              <h3 className="text-sm font-bold text-white">
                Correo Remitente Gmail (independiente de Google Drive)
              </h3>
              <p className="text-xs text-zinc-400">
                Autoriza la cuenta remitente para enviar desde el panel. Gmail con OAuth es el método recomendado.
              </p>
            </div>

          </div>
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`rounded-full px-3 py-1 font-semibold ${
                isConfigured ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {isConfigured ? `✓ ${emailCfg.sender_email}` : 'Sin configurar'}
            </span>
            {configOpen ? <ChevronUp className="h-4 w-4 text-zinc-400" /> : <ChevronDown className="h-4 w-4 text-zinc-400" />}
          </div>
        </button>

        {configOpen && (
          <form onSubmit={handleSaveCfg} className="space-y-4 border-t border-zinc-800 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="mail-name" className="mb-1 block text-xs text-zinc-400">Nombre remitente</label>
                <input
                  id="mail-name"
                  type="text"
                  value={emailCfg.sender_name}
                  onChange={(e) => setEmailCfg({ ...emailCfg, sender_name: e.target.value })}
                  placeholder="Nombre de tu negocio"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="mail-sender" className="mb-1 block text-xs text-zinc-400">Correo Gmail remitente</label>
                <input
                  id="mail-sender"
                  type="email"
                  required
                  value={emailCfg.sender_email}
                  onChange={(e) => setEmailCfg({ ...emailCfg, sender_email: e.target.value })}
                  placeholder="negocio@gmail.com"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="mail-pass" className="mb-1 block text-xs text-zinc-400">Contraseña de aplicación Gmail</label>
                <input
                  id="mail-pass"
                  type="password"
                  autoComplete="off"
                  value={appPassword}
                  onChange={(e) => setAppPassword(e.target.value)}
                  placeholder={emailCfg.has_app_password ? 'Guardada (dejar vacío para mantener)' : '16 caracteres (ej. abcd efgh ijkl mnop)'}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="smtp-port" className="mb-1 block text-xs text-zinc-400">Seguridad y puerto</label>
                <select
                  id="smtp-port"
                  value={emailCfg.smtp_port}
                  onChange={(e) => setEmailCfg({ ...emailCfg, smtp_port: Number(e.target.value) })}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                >
                  <option value={587}>587 · STARTTLS</option>
                  <option value={465}>465 · SSL/TLS</option>
                </select>
                <p className="mt-1 text-xs text-zinc-400">Gmail admite ambos; cambia a 465 si 587 se cierra.</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
              <div>
                <p className="text-xs font-semibold text-zinc-200">Envío autenticado con Google</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Autoriza Gmail para que Google envíe los mensajes. Requiere el Client ID configurado en Google Drive.
                </p>
                {emailCfg.gmail_connected && (
                  <p className="mt-1 text-xs text-emerald-400">Conectado: {emailCfg.gmail_connected_email}</p>
                )}
              </div>
              {emailCfg.gmail_connected ? (
                <button type="button" onClick={onDisconnectGmail} className="min-h-11 rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800">
                  Desconectar
                </button>
              ) : (
                <button type="button" onClick={onConnectGmail} className="min-h-11 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400">
                  Conectar Gmail con Google
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">
                Políticas de servicio por defecto (se insertan en las plantillas)
              </label>
              <textarea
                rows={4}
                aria-label="Políticas de servicio"
                value={emailCfg.service_policies}
                onChange={(e) => setEmailCfg({ ...emailCfg, service_policies: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-zinc-400">
                Cómo obtenerla: Cuenta Google → Seguridad → Verificación en 2 pasos → Contraseñas de aplicaciones. «Probar sin guardar» envía un correo a tu dirección con lo escrito arriba.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={testing || !emailCfg.sender_email || !(appPassword || emailCfg.has_app_password || emailCfg.gmail_connected)}
                  onClick={async () => {
                    setTesting(true);
                    try {
                      await onTestEmail(appPassword);
                    } finally {
                      setTesting(false);
                    }
                  }}
                  className="min-h-11 rounded-xl border border-zinc-700 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                >
                  {testing ? 'Probando...' : 'Probar sin guardar'}
                </button>
                <button
                  type="submit"
                  disabled={savingCfg}
                  className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  {savingCfg ? 'Guardando...' : 'Guardar Configuración'}
                </button>
              </div>
            </div>
            {emailCfg.last_error && <p className="text-xs text-red-400">Error SMTP: {emailCfg.last_error}</p>}
          </form>
        )}
      </div>

      {/* Composer + History */}
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-3">
        <details className="group self-start rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 md:col-span-2">
          <summary className="min-h-11 flex cursor-pointer list-none items-center gap-2 text-base font-bold text-white">
            <Mail className="h-4 w-4 text-amber-400" /> Redactar Correo
            <span className="ml-auto text-zinc-400 transition group-open:rotate-180">⌄</span>
          </summary>
          <form onSubmit={handleSend} className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                ...Object.entries(messageSettings.email_templates).map(([id, template]) => ({ id, label: template.label })),
                { id: 'custom', label: 'Libre' },
              ].map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className={`min-h-11 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    templateUsed === tpl.id
                      ? 'bg-amber-400 text-zinc-950'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              aria-label={t('{Cliente} {guardado|guardada:cliente}')}
              value={selectedClientId}
              onChange={(e) => handleSelectClient(e.target.value)}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
            >
              <option value="">{t('Elegir {cliente} {guardado|guardada:cliente} (opcional)')}</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.email ? `(${c.email})` : '(sin correo)'}
                </option>
              ))}
            </select>
            <input
              required
              type="email"
              aria-label="Correo destino"
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              placeholder="Correo destino *"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              aria-label={t('Nombre {del|de la:cliente} {cliente}')}
              value={toName}
              onChange={(e) => setToName(e.target.value)}
              placeholder={t('Nombre {del|de la:cliente} {cliente}')}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
            />
          </div>

          <input
            required
            type="text"
            aria-label="Asunto del correo"
              value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Asunto del correo *"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
          />

          <textarea
            required
            rows={10}
            aria-label="Mensaje del correo"
              value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Escribe tu mensaje, o elige una plantilla arriba..."
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white leading-relaxed"
          />

          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
              <FileText className="h-3.5 w-3.5" /> Se enviará desde {emailCfg.sender_email || 'tu Gmail configurado'}
            </span>
            <button
              type="submit"
              disabled={sending}
              className="min-h-11 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              <Send className="h-4 w-4" /> {sending ? 'Enviando...' : 'Enviar Correo'}
            </button>
          </div>
          </form>
        </details>

        {/* Sent History */}
        <details className="group self-start rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
          <summary className="min-h-11 flex cursor-pointer list-none items-center gap-2 text-sm font-bold text-white">
            <Sparkles className="h-4 w-4 text-amber-400" /> Historial de Envíos
            <span className="ml-auto text-zinc-400 transition group-open:rotate-180">⌄</span>
          </summary>
          <div className="mt-3">
          {emailLogs.length === 0 ? (
            <p className="py-12 text-center text-xs text-zinc-400">Aún no has enviado correos desde aquí.</p>
          ) : (
            <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
              {emailLogs.map((log) => (
                <div key={log.id} className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-white">{log.recipient_name || log.recipient_email}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                        log.status === 'sent' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                      }`}
                    >
                      {log.status === 'sent' ? <CheckCircle2 className="h-3 w-3" /> : null}
                      {log.status === 'sent' ? 'Enviado' : 'Error'}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-zinc-300">{log.subject}</p>
                  <p className="mt-1 text-xs text-zinc-400">
                    {log.recipient_email} • {new Date(log.created_at).toLocaleString('es-CL')}
                  </p>
                  {log.error_message && <p className="mt-1 text-xs text-red-400">{log.error_message}</p>}
                </div>
              ))}
            </div>
          )}
          </div>
        </details>
      </div>
    </div>
  );
}
