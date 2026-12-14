import { useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { apiFetch } from '../../../api';
import { FIELD, PRIMARY } from './sell/estilos';

type Care = { assigned_to: string; sales_stage: string; follow_up: string; follow_up_note: string };
type Full = Care & { notes: { id: number; text: string; author: string; created_at: string }[]; people: string[] };

const STAGES = { '': 'Sin etapa', nuevo: 'Nuevo', interesado: 'Interesado', cotizado: 'Cotizado', ganado: 'Ganado', perdido: 'Perdido' };

/** Lo que el equipo anota sobre el chat. Nada de esto se envía a quien escribe. */
export function Seguimiento({ convId }: { convId: number }) {
  const [full, setFull] = useState<Full>();
  const [form, setForm] = useState<Care>({ assigned_to: '', sales_stage: '', follow_up: '', follow_up_note: '' });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const url = `/api/admin/inbox/conversations/${convId}/care`;

  const load = (data: Full) => {
    const { assigned_to, sales_stage, follow_up, follow_up_note } = data;
    setFull(data);
    setForm({ assigned_to, sales_stage, follow_up, follow_up_note });
  };

  const run = async (path: string, method: string, body?: object) => {
    setBusy(true);
    setError('');
    try {
      const data = await apiFetch<Full>(url + path, { method, body: body && JSON.stringify(body) }, true);
      setBusy(false);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
      setBusy(false);
    }
  };

  useEffect(() => {
    let current = true;
    apiFetch<Full>(url, {}, true)
      .then((data) => current && load(data))
      .catch((err) => current && setError(err instanceof Error ? err.message : 'No se pudo cargar la ficha.'));
    return () => {
      current = false;
    };
  }, [url]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const data = await run('', 'PUT', form);
    if (data) load(data);
  };

  // Guardar o borrar una nota no pisa lo que se esté editando arriba.
  const addNote = async (event: FormEvent) => {
    event.preventDefault();
    const data = await run('/notes', 'POST', { text: note });
    if (!data) return;
    setFull(data);
    setNote('');
  };
  const removeNote = async (id: number) => {
    const data = await run(`/notes/${id}`, 'DELETE');
    if (data) setFull(data);
  };

  const field = (name: keyof Care) => ({ value: form[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) });

  return (
    <div data-seguimiento className="space-y-5 text-xs text-zinc-300">
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!full && !error && <p className="text-zinc-400">Cargando…</p>}
      {full && (
        <>
          <form onSubmit={save} className="space-y-2">
            <label className="block">A cargo de
              <select name="persona" {...field('assigned_to')} className={FIELD}>
                <option value="">Nadie</option>
                {full.people.map((person) => <option key={person}>{person}</option>)}
              </select>
            </label>
            <label className="block">Etapa de venta
              <select name="etapa" {...field('sales_stage')} className={FIELD}>
                {Object.entries(STAGES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="block">Recordar el
              <input type="date" {...field('follow_up')} className={FIELD} />
            </label>
            <label className="block">Para qué
              <input maxLength={200} {...field('follow_up_note')} className={FIELD} />
            </label>
            <button type="submit" disabled={busy} className={PRIMARY}>Guardar seguimiento</button>
          </form>
          <form onSubmit={addNote} className="space-y-2">
            <label className="block">Nota interna
              <textarea required maxLength={2000} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={`${FIELD} py-2`} />
            </label>
            <p className="text-zinc-400">Solo la ve el equipo.</p>
            <button type="submit" disabled={busy || !note.trim()} className={PRIMARY}>Guardar nota</button>
          </form>
          <ul className="space-y-2">
            {full.notes.map((item) => (
              <li key={item.id} className="flex items-start gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 py-1 pl-3">
                <div className="min-w-0 flex-1 py-1">
                  <p className="whitespace-pre-wrap break-words text-sm text-zinc-100">{item.text}</p>
                  <p className="text-zinc-400">{item.author} · {new Date(item.created_at).toLocaleDateString('es')}</p>
                </div>
                <button type="button" disabled={busy} onClick={() => void removeNote(item.id)} aria-label="Borrar nota" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded text-zinc-400 hover:text-rose-300">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
