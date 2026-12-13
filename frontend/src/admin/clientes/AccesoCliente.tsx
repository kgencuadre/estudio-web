import { t } from '../../lib/terms';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';

const CAMPO = 'min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white';

/** Cuenta privada con la que el cliente entra en /cliente. */
export function AccesoCliente({ clientId }: { clientId: number }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const url = `/api/admin/clients/${clientId}/portal-account`;

  useEffect(() => {
    apiFetch<{ enabled: boolean; email: string }>(url, {}, true)
      .then((v) => { setEnabled(v.enabled); setEmail(v.email); })
      .catch((e) => setMessage(e instanceof Error ? e.message : 'No se pudo consultar la cuenta'));
  }, [url]);

  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  };
  const save = () => run(async () => {
    const data = await apiFetch<{ email: string }>(url, { method: 'PUT', body: JSON.stringify({ email, password }) }, true);
    setEnabled(true);
    setEmail(data.email);
    setPassword('');
    setMessage(t('Cuenta guardada. Acceso {del|de la:cliente} {cliente}: /cliente'));
  }, 'No se pudo guardar la cuenta');
  const remove = () => run(async () => {
    await apiFetch(url, { method: 'DELETE' }, true);
    setEnabled(false);
    setEmail('');
    setMessage('Acceso eliminado');
  }, 'No se pudo eliminar el acceso');

  return (
    <section aria-label={t('Acceso privado {del|de la:cliente} {cliente}')} className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
      <h4 className="text-sm font-semibold text-white">{t('Acceso privado {del|de la:cliente} {cliente}')}</h4>
      <p className="text-xs text-zinc-400">Inicia sesión en /cliente para ver sus galerías asignadas.</p>
      <input type="email" autoComplete="email" aria-label="Correo de acceso" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Correo de acceso" className={CAMPO} />
      <input type="password" autoComplete="new-password" aria-label="Contraseña de acceso" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={enabled ? 'Nueva contraseña (opcional)' : 'Contraseña inicial (mínimo 8 caracteres)'} className={CAMPO} />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={save} disabled={busy} className="min-h-11 rounded-lg bg-amber-400 px-4 text-sm font-semibold text-zinc-950 disabled:opacity-60">
          {busy ? 'Guardando…' : enabled ? 'Guardar acceso' : 'Crear acceso'}
        </button>
        {enabled && <button type="button" onClick={remove} disabled={busy} className="min-h-11 rounded-lg border border-red-800 px-4 text-sm text-red-300">Eliminar acceso</button>}
      </div>
      {message && <p role="status" className="text-xs text-zinc-300">{message}</p>}
    </section>
  );
}
