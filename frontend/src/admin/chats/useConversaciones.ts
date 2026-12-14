import { t } from '../../lib/terms';
import { useState } from 'react';
import { apiFetch } from '../../api';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';
import type { ChatChanges } from '../../components/admin/chats/organizar';

export function useConversaciones(datos: Datos, avisos: Avisos) {
  const { conversations, refreshDashboard, refreshClients, refreshConversations, refreshAutomations } = datos;
  const { showToast, runAction } = avisos;
  // WhatsApp Simulator
  const [waSim, setWaSim] = useState({
    phone: '+5491155551234',
    name: 'Sofía Martínez',
    message: '',
  });
  const [waLoading, setWaLoading] = useState(false);

  // Instagram Simulator
  const [igSim, setIgSim] = useState({
    username: '@sofia.ejemplo',
    message: '',
  });
  const [igLoading, setIgLoading] = useState(false);

  const handleToggleConvAi = async (convId: number, paused: boolean) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/conversations/${convId}/toggle-ai`, { method: 'PATCH', body: JSON.stringify({ paused }) }, true);
      await refreshConversations();
    }, 'Estado de IA actualizado');
  };

  // Sin aviso emergente: si falla, el mensaje queda marcado en el propio chat.
  const handleManualReply = async (convId: number, message: string, clientId: string, file?: File, replyTo?: number) => {
    const url = `/api/admin/conversations/${convId}`;
    if (file) {
      const form = new FormData();
      form.append('file', file);
      form.append('caption', message);
      form.append('client_id', clientId);
      if (replyTo) form.append('reply_to_id', String(replyTo));
      await apiFetch(`${url}/reply-file`, { method: 'POST', body: form }, true);
    } else {
      await apiFetch(`${url}/reply`, { method: 'POST', body: JSON.stringify({ message, client_id: clientId, reply_to_id: replyTo }) }, true);
    }
    // Ya está enviado: si refrescar falla, la bandeja se pone al día sola.
    await refreshConversations().catch(() => undefined);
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
        showToast('success', `${t('Vinculado a {cliente} existente')}: ${res.client_name}`);
      }
    }, 'Contacto guardado en Base de Datos');
  };

  const handleToggleArchive = async (convId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/conversations/${convId}/archive`, { method: 'PATCH' }, true);
      await refreshConversations();
    }, 'Estado de archivo actualizado');
  };

  // Sin aviso emergente: el cambio se ve en la propia lista.
  const handleOrganize = async (convId: number, changes: ChatChanges) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/inbox/conversations/${convId}`, { method: 'PATCH', body: JSON.stringify(changes) }, true);
      await refreshConversations();
    });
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

  return {
    waSim, setWaSim, waLoading, igSim, setIgSim, igLoading, handleToggleConvAi, handleManualReply, handleRenameConversation,
    handleSaveConversationClient, handleToggleArchive, handleOrganize, handleToggleStar, handleUpdateLabels, handleDeleteConversation,
    handleSimulateWhatsApp, handleSimulateInstagram, handleDraftReply,
  };
}

export type Conversaciones = ReturnType<typeof useConversaciones>;
