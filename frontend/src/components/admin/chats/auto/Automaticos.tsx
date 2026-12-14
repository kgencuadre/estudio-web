import { useEffect, useState } from 'react';
import type React from 'react';
import { X } from 'lucide-react';
import { apiFetch } from '../../../../api';
import { t } from '../../../../lib/terms';

type Ajustes = {
  greeting_enabled: boolean; greeting_text: string; away_enabled: boolean; away_text: string;
  open_time: string; close_time: string; weekdays: string; person_first: boolean; pause_minutes: number;
};

const URL = '/api/admin/inbox/auto-messages';
const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const FIELD = 'min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-white focus:border-emerald-500 focus:outline-none sm:text-sm';

function Casilla({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2 font-semibold text-zinc-100">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-emerald-500" />
      {label}
    </label>
  );
}

/** Saludo, ausencia y horario de atención de la bandeja. */
export function Automaticos({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState<Ajustes>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<Ajustes>(URL, {}, true)
      .then(setForm)
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudieron cargar los ajustes.'));
  }, []);

  const set = (change: Partial<Ajustes>) => {
    setNotice('');
    setForm((current) => (current ? { ...current, ...change } : current));
  };
  const days = form?.weekdays.split(',').filter(Boolean) ?? [];
  const toggleDay = (day: string) => set({ weekdays: (days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort()).join(',') });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setForm(await apiFetch<Ajustes>(URL, { method: 'PUT', body: JSON.stringify(form) }, true));
      setNotice('Guardado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    }
    setBusy(false);
  };

  return (
    <section aria-label="Mensajes automáticos" className="min-h-0 flex-1 overflow-y-auto p-3 text-xs text-zinc-300">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-white">Mensajes automáticos</h4>
        <button type="button" onClick={onClose} aria-label="Cerrar mensajes automáticos" className="inline-flex h-11 w-11 items-center justify-center text-zinc-400 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      {error && <p role="alert" className="py-2 text-red-400">{error}</p>}
      {form && (
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <p className="text-zinc-400">Se envían solo en los chats que atiende una persona. Donde la IA está activa, contesta ella.</p>
          <Casilla label="Los chats nuevos los atiende una persona" checked={form.person_first} onChange={(person_first) => set({ person_first })} />
          <label className="block">Minutos que la IA espera después de que contesta una persona (0: no espera)
            <input type="number" inputMode="numeric" required min={0} max={1440} value={form.pause_minutes} onChange={(e) => set({ pause_minutes: Number(e.target.value) })} className={`${FIELD} mt-1`} />
          </label>

          <fieldset className="space-y-2 rounded-xl border border-zinc-800 p-2">
            <legend className="px-1 font-bold text-zinc-100">Horario de atención</legend>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
              <label>Abre<input type="time" required value={form.open_time} onChange={(e) => set({ open_time: e.target.value })} className={`${FIELD} mt-1`} /></label>
              <label>Cierra<input type="time" required value={form.close_time} onChange={(e) => set({ close_time: e.target.value })} className={`${FIELD} mt-1`} /></label>
            </div>
            <div role="group" aria-label="Días de atención" className="flex flex-wrap gap-1">
              {DAYS.map((name, index) => {
                const day = String(index + 1);
                const on = days.includes(day);
                return (
                  <button key={day} type="button" aria-pressed={on} onClick={() => toggleDay(day)} className={`min-h-11 min-w-11 rounded-lg px-2 font-semibold ${on ? 'bg-emerald-500 text-zinc-950' : 'border border-zinc-700 text-zinc-300'}`}>
                    {name}
                  </button>
                );
              })}
            </div>
            <p className="text-zinc-400">Los feriados son los días bloqueados de la agenda.</p>
          </fieldset>

          <Casilla label="Saludo al primer mensaje" checked={form.greeting_enabled} onChange={(greeting_enabled) => set({ greeting_enabled })} />
          <textarea aria-label="Texto del saludo" required rows={3} maxLength={1000} value={form.greeting_text} onChange={(e) => set({ greeting_text: e.target.value })} className={`${FIELD} py-2`} />

          <Casilla label="Aviso fuera de horario" checked={form.away_enabled} onChange={(away_enabled) => set({ away_enabled })} />
          <textarea aria-label="Texto de ausencia" required rows={3} maxLength={1000} value={form.away_text} onChange={(e) => set({ away_text: e.target.value })} className={`${FIELD} py-2`} />

          <p className="break-words text-zinc-400">{t('Se rellenan solos: {nombre} del {cliente}')}{', y {negocio}, {horario}, {direccion}, {telefono} y {correo} del perfil.'}</p>
          {notice && <p role="status" className="font-semibold text-emerald-400">{notice}</p>}
          <button type="submit" disabled={busy || !days.length} className="min-h-11 w-full rounded-xl bg-emerald-500 px-4 font-semibold text-zinc-950 disabled:opacity-50">Guardar</button>
        </form>
      )}
    </section>
  );
}
