import { t } from '../../lib/terms';
import { useState } from 'react';
import { apiFetch } from '../../api';
import type { Appointment, Extra } from '../../types';
import { localDateInputValue } from '../comun';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';

export function useCitas(datos: Datos, avisos: Avisos) {
  const { appointments, refreshAppointments } = datos;
  const { runAction } = avisos;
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
    extra: {} as Extra,
  });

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
      extra: {},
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
      extra: a.extra ?? {},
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
    }, editingApptId ? t('{Cita} {actualizado|actualizada:cita}') : t('{Cita} {agendado|agendada:cita}'));
  };

  const handleDeleteAppt = async (id: number) => {
    if (!confirm(t('¿Eliminar {este|esta:cita} {cita} de la agenda?'))) return;
    await runAction(async () => {
      await apiFetch(`/api/admin/appointments/${id}`, { method: 'DELETE' }, true);
      await refreshAppointments();
    }, t('{Cita} {eliminado|eliminada:cita}'));
  };

  const handleQuickApptStatus = async (id: number, status: string) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/appointments/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }, true);
      await refreshAppointments();
    }, `Estado cambiado a ${status}`);
  };

  return {
    showApptModal, setShowApptModal, editingApptId, apptForm, setApptForm, openNewAppt, openEditAppt,
    handleSaveAppt, handleDeleteAppt, handleQuickApptStatus,
  };
}

export type Citas = ReturnType<typeof useCitas>;
