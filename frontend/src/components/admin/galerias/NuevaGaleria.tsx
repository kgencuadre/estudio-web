import { t } from '../../../lib/terms';
import React, { useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import type { ExpiryUnit, GalleriesTabProps } from './tipos';

type Props = Pick<GalleriesTabProps, 'clients' | 'onCreateGallery' | 'onEnsurePortfolio'> & {
  setExpandedGalleries: React.Dispatch<React.SetStateAction<Record<number, boolean>>>;
  setSearch: (value: string) => void;
};

export function NuevaGaleria({ clients, onCreateGallery, onEnsurePortfolio, setExpandedGalleries, setSearch }: Props) {
  const [form, setForm] = useState({
    title: '',
    client_id: '',
    event_date: '',
    access_pin: '',
    expires_value: '',
    expires_unit: '' as ExpiryUnit,
    allow_download: true,
    included_favorites: '',
    extra_photo_price: '',
    require_full_payment: false,
    watermark_text: '',
  });

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    await onCreateGallery({
      title: form.title.trim(),
      client_id: form.client_id ? Number(form.client_id) : null,
      event_date: form.event_date,
      access_pin: form.access_pin.trim(),
      expires_value: form.expires_unit && form.expires_value ? Number(form.expires_value) : null,
      expires_unit: form.expires_unit,
      allow_download: form.allow_download,
      included_favorites: form.included_favorites ? Number(form.included_favorites) : 0,
      extra_photo_price: form.extra_photo_price ? Number(form.extra_photo_price) : 0,
      require_full_payment: form.require_full_payment,
      watermark_text: form.watermark_text.trim(),
    });
    setForm({
      title: '', client_id: '', event_date: '', access_pin: '', expires_value: '', expires_unit: '',
      allow_download: true, included_favorites: '', extra_photo_price: '', require_full_payment: false, watermark_text: '',
    });
  };

  return (
    <form
      onSubmit={handleSubmitCreate}
      className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 space-y-3"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Nueva Galería</h3>
        <span className="text-xs text-zinc-500">El cronómetro elimina la galería y sus fotos al vencer</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <input
          required
          type="text"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="Título (ej. Cumpleaños Sofía)"
          className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
        />
        <select
          aria-label={t('{Cliente}')}
          value={form.client_id}
          onChange={(e) => setForm({ ...form, client_id: e.target.value })}
          className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
        >
          <option value="">{t('Sin {cliente} {asignado|asignada:cliente}')}</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Fecha del evento"
          value={form.event_date}
          onChange={(e) => setForm({ ...form, event_date: e.target.value })}
          className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
        />
        <input
          type="text"
          inputMode="numeric"
          maxLength={20}
          value={form.access_pin}
          onChange={(e) => setForm({ ...form, access_pin: e.target.value })}
          placeholder="PIN opcional (ej. 1234)"
          className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
        />
        <div className="flex gap-1.5">
          <select
            aria-label="Unidad de caducidad"
            value={form.expires_unit}
            onChange={(e) => {
              const u = e.target.value as ExpiryUnit;
              setForm({
                ...form,
                expires_unit: u,
                expires_value: u && !form.expires_value ? (u === 'days' ? '30' : u === 'months' ? '3' : '1') : form.expires_value,
              });
            }}
            className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
          >
            <option value="">Sin expiración</option>
            <option value="days">Días</option>
            <option value="months">Meses</option>
            <option value="years">Años</option>
          </select>
          {form.expires_unit && (
            <input
              type="number"
              min={1}
              max={365}
              value={form.expires_value}
              onChange={(e) => setForm({ ...form, expires_value: e.target.value })}
              placeholder="Cant."
              className="min-h-11 w-20 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          )}
        </div>
        <button
          type="submit"
          className="min-h-11 min-w-11 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
        >
          <Plus className="h-4 w-4" /> Crear Galería
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={form.allow_download} onChange={e => setForm({ ...form, allow_download: e.target.checked })} className="h-4 w-4 accent-amber-400" />
          {t('Permitir que {los|las:cliente} {clientes} descarguen las fotos')}
        </label>
        <input
          type="number"
          min={0}
          aria-label="Fotos incluidas"
          placeholder="Favoritas incluidas (ej. 20)"
          value={form.included_favorites}
          onChange={(e) => setForm({ ...form, included_favorites: e.target.value })}
          className="min-h-11 w-44 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-xs text-white"
        />
        <input
          type="number"
          min={0}
          aria-label="Precio por foto extra"
          placeholder="Precio foto extra"
          value={form.extra_photo_price}
          onChange={(e) => setForm({ ...form, extra_photo_price: e.target.value })}
          className="min-h-11 w-40 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-xs text-white"
        />
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={form.require_full_payment}
            onChange={(e) => setForm({ ...form, require_full_payment: e.target.checked })}
            className="h-4 w-4 accent-amber-400"
          />
          Bloquear descarga y poner marca de agua hasta saldar pago
        </label>
        {form.require_full_payment && (
          <input
            type="text"
            aria-label="Texto de marca de agua"
            placeholder="Marca de agua (opcional)"
            value={form.watermark_text}
            onChange={(e) => setForm({ ...form, watermark_text: e.target.value })}
            className="min-h-11 w-44 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-xs text-white"
          />
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5 text-xs">
        <span className="text-zinc-400">
          ¿Quieres subir fotos directamente a la web pública? Usa la galería permanente del portafolio y marca ★ en las fotos.
        </span>
        <button
          type="button"
          onClick={async () => {
            const id = await onEnsurePortfolio();
            setExpandedGalleries((prev) => ({ ...prev, [id]: true }));
            setSearch('Portafolio');
          }}
          className="min-h-11 min-w-11 inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 font-semibold text-amber-300 hover:bg-amber-400/20"
        >
          <Sparkles className="h-3.5 w-3.5" /> Abrir Galería de Portafolio
        </button>
      </div>
    </form>
  );
}
