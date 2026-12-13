import { useState } from 'react';
import { apiFetch } from '../../api';
import type { Package } from '../../types';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';
import { t } from '../../lib/terms';

const EMPTY_FORM = {
  name: '',
  price: '',
  description: '',
  deliverables: '',
  is_popular: false,
  is_active: true,
  kind: 'servicio' as 'servicio' | 'producto',
  category: '',
  duration_minutes: '',
  stock: '',
};

export function usePaquetes(datos: Datos, avisos: Avisos) {
  const { packages, refreshPackages } = datos;
  const { runAction } = avisos;
  // Package Modal (Create / Edit)
  const [showPkgModal, setShowPkgModal] = useState(false);
  const [editingPkgId, setEditingPkgId] = useState<number | null>(null);
  const [pkgForm, setPkgForm] = useState(EMPTY_FORM);
  const [photo, setPhoto] = useState<File | null>(null);

  const openNewPackage = () => {
    setEditingPkgId(null);
    setPkgForm(EMPTY_FORM);
    setPhoto(null);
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
      kind: p.kind || 'servicio',
      category: p.category || '',
      duration_minutes: p.duration_minutes ? String(p.duration_minutes) : '',
      stock: p.stock == null ? '' : String(p.stock),
    });
    setPhoto(null);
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
      kind: pkgForm.kind,
      category: pkgForm.category,
      duration_minutes: Number(pkgForm.duration_minutes || 0),
      stock: pkgForm.stock === '' ? null : Number(pkgForm.stock),
    };
    await runAction(async () => {
      const url = editingPkgId ? `/api/admin/packages/${editingPkgId}` : '/api/admin/packages';
      const saved = await apiFetch<Package>(url, { method: editingPkgId ? 'PATCH' : 'POST', body: JSON.stringify(payload) }, true);
      if (photo) {
        // Si la foto falla, el formulario queda abierto sobre lo ya guardado: no se duplica al reintentar.
        setEditingPkgId(saved.id);
        await refreshPackages();
        const body = new FormData();
        body.append('file', photo);
        await apiFetch(`/api/admin/packages/${saved.id}/photo`, { method: 'POST', body }, true);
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
    showPkgModal, setShowPkgModal, editingPkgId, pkgForm, setPkgForm, setPhoto, openNewPackage, openEditPackage,
    handleSavePackage, handleDeletePackage,
  };
}

export type Paquetes = ReturnType<typeof usePaquetes>;
