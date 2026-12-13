import { useState, type FormEvent } from 'react';
import { apiFetch, setAdminToken } from '../../api';

const MIN_LENGTH = 10;
const EMPTY = { current: '', next: '', repeat: '' };
const FIELDS = [
  { key: 'current', label: 'Contraseña actual', autoComplete: 'current-password' },
  { key: 'next', label: 'Contraseña nueva', autoComplete: 'new-password' },
  { key: 'repeat', label: 'Repite la nueva', autoComplete: 'new-password' },
] as const;

export function PasswordPanel() {
  const [form, setForm] = useState(EMPTY);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // Recrea el formulario tras guardar para que los campos vacíos no queden marcados en rojo.
  const [saved, setSaved] = useState(0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (form.next !== form.repeat) { setMessage('Las contraseñas nuevas no coinciden.'); return; }
    setBusy(true);
    try {
      const result = await apiFetch<{ token: string }>(
        '/api/admin/password',
        { method: 'POST', body: JSON.stringify({ current: form.current, new: form.next }) },
        true,
      );
      setAdminToken(result.token);
      setForm(EMPTY);
      setSaved((count) => count + 1);
      setMessage('Contraseña cambiada. Las demás sesiones abiertas se han cerrado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo cambiar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="font-bold text-white">Contraseña del panel</h2>
      <p className="mt-1 text-sm text-zinc-400">Mínimo {MIN_LENGTH} caracteres, sin comillas, \ ni $.</p>
      <form key={saved} onSubmit={submit} className="mt-3 flex max-w-sm flex-col gap-3">
        {FIELDS.map(({ key, label, autoComplete }) => (
          <label key={key} className="text-sm text-zinc-300">
            {label}
            <input
              type="password"
              required
              minLength={key === 'current' ? undefined : MIN_LENGTH}
              autoComplete={autoComplete}
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className="min-h-11 mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white"
            />
          </label>
        ))}
        <p role="status" className="text-sm text-amber-300 empty:-mt-3">{message}</p>
        <button disabled={busy} className="min-h-11 self-start rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">
          Cambiar contraseña
        </button>
      </form>
    </section>
  );
}
