import { useEffect, useState } from 'react';
import { ClipboardList, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../../api';
import type { Package } from '../../types';

interface QField {
  key: string;
  label: string;
  type: 'text' | 'longtext' | 'number' | 'date' | 'select';
  required: boolean;
  options: string[];
}

interface QTemplate {
  id: number;
  name: string;
  package_id: number | null;
  description: string;
  fields: QField[];
}

export function CuestionariosPanel() {
  const [templates, setTemplates] = useState<QTemplate[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [name, setName] = useState('');
  const [packageId, setPackageId] = useState('');
  const [fields, setFields] = useState<QField[]>([
    { key: 'detalles', label: '¿Qué debemos considerar antes de empezar?', type: 'longtext', required: true, options: [] },
  ]);
  const [newLabel, setNewLabel] = useState('');
  const [newRequired, setNewRequired] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([
      apiFetch<QTemplate[]>('/api/admin/questionnaire-templates', {}, true),
      apiFetch<Package[]>('/api/admin/packages', {}, true),
    ]).then(([tpls, pkgs]) => {
      setTemplates(tpls);
      setPackages(pkgs);
    }).catch(() => {});
  }, []);

  const addQuestion = () => {
    if (!newLabel.trim()) return;
    const key = `p_${Date.now()}`;
    setFields((prev) => [...prev, { key, label: newLabel.trim(), type: 'text', required: newRequired, options: [] }]);
    setNewLabel('');
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || fields.length === 0) return;
    setBusy(true);
    try {
      const created = await apiFetch<QTemplate>('/api/admin/questionnaire-templates', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          package_id: packageId ? Number(packageId) : null,
          fields,
        }),
      }, true);
      setTemplates((prev) => [created, ...prev]);
      setName('');
      setPackageId('');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    await apiFetch(`/api/admin/questionnaire-templates/${id}`, { method: 'DELETE' }, true);
    setTemplates((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="flex items-center gap-2 font-bold text-white">
        <ClipboardList className="h-5 w-5 text-amber-400" aria-hidden="true" /> Cuestionarios previos al servicio
      </h2>
      <p className="mt-1 text-sm text-zinc-400">Define preguntas por servicio para enviar antes de cada trabajo.</p>

      <form onSubmit={create} className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="q-tpl-name" className="block text-xs font-semibold text-zinc-300">Nombre del cuestionario</label>
            <input
              id="q-tpl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Datos previos a la sesión"
              className="mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="q-tpl-pkg" className="block text-xs font-semibold text-zinc-300">Servicio (opcional)</label>
            <select
              id="q-tpl-pkg"
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            >
              <option value="">Cualquier servicio</option>
              {packages.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
            </select>
          </div>
        </div>

        <ul className="space-y-1.5 text-xs text-zinc-300">
          {fields.map((f, idx) => (
            <li key={f.key} className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2">
              <span>{f.label} {f.required ? '(obligatoria)' : ''}</span>
              {fields.length > 1 && (
                <button
                  type="button"
                  aria-label={`Quitar pregunta ${f.label}`}
                  onClick={() => setFields((prev) => prev.filter((_, i) => i !== idx))}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-red-300 hover:bg-red-500/10"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Nueva pregunta"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Agregar pregunta…"
            className="min-h-11 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          />
          <label className="flex min-h-11 items-center gap-2 px-2 text-xs text-zinc-300">
            <input type="checkbox" checked={newRequired} onChange={(e) => setNewRequired(e.target.checked)} className="h-4 w-4" />
            Obligatoria
          </label>
          <button
            type="button"
            onClick={addQuestion}
            className="min-h-11 rounded-xl border border-zinc-700 px-3 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            + Pregunta
          </button>
        </div>

        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> {busy ? 'Guardando…' : 'Guardar cuestionario'}
        </button>
      </form>

      {templates.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-zinc-800 pt-4">
          {templates.map((tpl) => (
            <li key={tpl.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">{tpl.name}</p>
                <p className="text-xs text-zinc-400">{tpl.fields.length} preguntas</p>
              </div>
              <button
                type="button"
                onClick={() => void remove(tpl.id)}
                aria-label={`Eliminar cuestionario ${tpl.name}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-red-300 hover:bg-red-500/10"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
