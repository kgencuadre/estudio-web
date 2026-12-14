import { useEffect, useState, type FormEvent } from 'react';
import { UserMinus } from 'lucide-react';
import { apiFetch } from '../../api';

const MIN_LENGTH = 8;
const EMPTY = { name: '', password: '' };
const INPUT = 'mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white';

interface Persona { id: number; name: string }

const texto = (error: unknown) => (error instanceof Error ? error.message : 'No se pudo completar. Inténtalo de nuevo.');

export function EquipoPanel() {
  const [team, setTeam] = useState<Persona[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // Recrea el formulario tras guardar para que los campos vacíos no queden marcados en rojo.
  const [saved, setSaved] = useState(0);

  const load = () => apiFetch<Persona[]>('/api/admin/team', {}, true).then(setTeam).catch((error) => setMessage(texto(error)));
  useEffect(() => { void load(); }, []);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/admin/team', { method: 'POST', body: JSON.stringify(form) }, true);
      setMessage(`Listo: ${form.name.trim()} ya puede entrar con su usuario y contraseña.`);
      setForm(EMPTY);
      setSaved((count) => count + 1);
      await load();
    } catch (error) {
      setMessage(texto(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (person: Persona) => {
    if (!confirm(`¿Quitar el acceso de ${person.name}? Sus respuestas anteriores conservan su nombre.`)) return;
    try {
      await apiFetch(`/api/admin/team/${person.id}`, { method: 'DELETE' }, true);
      setMessage(`${person.name} ya no tiene acceso.`);
      await load();
    } catch (error) {
      setMessage(texto(error));
    }
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="font-bold text-white">Equipo</h2>
      <p className="mt-1 text-sm text-zinc-400">
        Quien entra como «atención» responde la bandeja y lleva la agenda. No ve los ajustes, las fichas ni los cobros.
      </p>
      {team.length > 0 && (
        <ul className="mt-3 max-w-sm divide-y divide-zinc-800 rounded-xl border border-zinc-800">
          {team.map((person) => (
            <li key={person.id} className="flex items-center justify-between gap-3 py-1 pl-3 pr-1">
              <span className="min-w-0 truncate text-sm text-zinc-100">{person.name} <span className="text-zinc-500">· atención</span></span>
              <button type="button" onClick={() => void remove(person)} aria-label={`Quitar a ${person.name}`} title="Quitar acceso" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-500/10 hover:text-red-300">
                <UserMinus className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form key={saved} onSubmit={add} className="mt-3 flex max-w-sm flex-col gap-3">
        <label className="text-sm text-zinc-300">
          Usuario
          <input required maxLength={40} autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT} />
        </label>
        <label className="text-sm text-zinc-300">
          Contraseña (mínimo {MIN_LENGTH} caracteres)
          <input required type="password" minLength={MIN_LENGTH} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={INPUT} />
        </label>
        <p role="status" className="text-sm text-amber-300 empty:-mt-3">{message}</p>
        <button disabled={busy} className="min-h-11 self-start rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">
          Agregar persona
        </button>
      </form>
    </section>
  );
}
