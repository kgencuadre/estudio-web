import { t } from '../../lib/terms';
import { useState } from 'react';
import { apiFetch } from '../../api';
import type { EmailConfigData, EmailLog, MessageContentSettingsData } from '../../types';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';

export function useCorreos(datos: Datos, avisos: Avisos) {
  const { emailCfg, setEmailCfg, setEmailLogs, messageContent, setMessageContent, refreshDashboard } = datos;
  const { showToast, runAction } = avisos;
  const [savingMessageContent, setSavingMessageContent] = useState(false);
  const [messageContentSaved, setMessageContentSaved] = useState(false);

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

  const handleTestEmail = async (appPassword: string) => {
    await runAction(async () => {
      const { sender_name, sender_email, smtp_port } = emailCfg;
      const draft = { sender_name, sender_email, smtp_port, app_password: appPassword.trim() };
      await apiFetch('/api/admin/emails/test', { method: 'POST', body: JSON.stringify(draft) }, true);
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
    }, t('Correo enviado {al|a la:cliente} {cliente}'));
  };

  return {
    savingMessageContent, messageContentSaved, handleConnectGmail, handleDisconnectGmail, handleSaveEmailConfig,
    handleSaveMessageContent, handleTestEmail, handleSendEmail,
  };
}

export type Correos = ReturnType<typeof useCorreos>;
