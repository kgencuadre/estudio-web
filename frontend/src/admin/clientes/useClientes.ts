import { t } from '../../lib/terms';
import { useState } from 'react';
import { ApiError, apiFetch } from '../../api';
import type { Client, Extra } from '../../types';
import type { Tab } from '../comun';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';

export function useClientes(datos: Datos, avisos: Avisos, setTab: (tab: Tab) => void) {
  const { clients, bookings, packages, selectedClient, setSelectedClient, refreshDashboard, refreshClients, refreshGalleries, refreshBookings } = datos;
  const { showToast, runAction } = avisos;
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
    extra: {} as Extra,
  });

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
      extra: {},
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
      tag_label: c.tag_label || t('{Cliente}'),
      package_id: c.package_id ? String(c.package_id) : '',
      total_amount: String(c.total_amount ?? 0),
      amount_paid: String(c.amount_paid ?? 0),
      session_date: c.session_date || '',
      notes: c.notes || '',
      extra: c.extra ?? {},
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
      if (!confirm(t('¿Crear {otro|otra:cliente} {cliente} de todos modos?'))) throw err;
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
      extra: clientForm.extra,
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
      showToast('success', editingClientId ? t('{Cliente} {actualizado|actualizada:cliente}') : t('{Cliente} {creado|creada:cliente}'));
    });
  };

  const handleDeleteClient = async (id: number) => {
    if (!confirm(t('¿Eliminar {este|esta:cliente} {cliente} y sus galerías?'))) return;
    await runAction(async () => {
      await apiFetch(`/api/admin/clients/${id}`, { method: 'DELETE' }, true);
      if (selectedClient?.id === id) setSelectedClient(null);
      await Promise.all([refreshClients(), refreshGalleries(), refreshDashboard()]);
    }, t('{Cliente} {eliminado|eliminada:cliente}'));
  };

  const handleConvertBooking = async (bookingId: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/bookings/${bookingId}/convert`, { method: 'POST' }, true);
      await Promise.all([refreshBookings(), refreshClients(), refreshDashboard()]);
      setTab('clients');
    }, t('Solicitud convertida a {cliente}'));
  };

  return {
    showClientModal, setShowClientModal, editingClientId, clientForm, setClientForm, openNewClient, openEditClient,
    handleSaveClient, handleDeleteClient, handleConvertBooking,
  };
}

export type Clientes = ReturnType<typeof useClientes>;
