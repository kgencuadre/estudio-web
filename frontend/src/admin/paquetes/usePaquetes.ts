import { useState } from 'react';
import { apiFetch } from '../../api';
import type { Package } from '../../types';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';
import { t } from '../../lib/terms';

export function usePaquetes(datos: Datos, avisos: Avisos) {
  const { packages, refreshPackages } = datos;
  const { runAction } = avisos;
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
    }, editingPkgId ? t('{Servicio} {actualizado|actualizada:servicio}') : t('{Servicio} {creado|creada:servicio}'));
  };

  const handleDeletePackage = async (id: number) => {
    await runAction(async () => {
      await apiFetch(`/api/admin/packages/${id}`, { method: 'DELETE' }, true);
      await refreshPackages();
    }, t('{Servicio} {eliminado|eliminada:servicio}'));
  };

  return {
    showPkgModal, setShowPkgModal, editingPkgId, pkgForm, setPkgForm, openNewPackage, openEditPackage,
    handleSavePackage, handleDeletePackage,
  };
}

export type Paquetes = ReturnType<typeof usePaquetes>;
