import { useEffect, useState } from 'react';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../../api';
import type { ContractTemplate, Package } from '../../types';

const DEFAULT_BODY =
  'Entre {negocio} y {cliente}, se acuerda el servicio {servicio} para la fecha {fecha}, por un monto total de {monto}.\n\nEntregables: {entregables}.';

export function ContratosPanel() {
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [name, setName] = useState('');
  const [packageId, setPackageId] = useState<string>('');
  const [body, setBody] = useState(DEFAULT_BODY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [tpls, pkgs] = await Promise.all([
        apiFetch<ContractTemplate[]>('/api/admin/contract-templates', {}, true),
        apiFetch<Package[]>('/api/admin/packages', {}, true),
      ]);
      setTemplates(tpls);
      setPackages(pkgs);
    } catch {
      // ignora carga inicial si aún no hay datos
    }
  };

  useEffect(() => { void load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return;
    setBusy(true);
    setError('');
    try {
      const created = await apiFetch<ContractTemplate>('/api/admin/contract-templates', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          package_id: packageId ? Number(packageId) : null,
          body: body.trim(),
        }),
      }, true);
      setTemplates((prev) => [created, ...prev]);
      setName('');
      setPackageId('');
      setBody(DEFAULT_BODY);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la plantilla.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await apiFetch(`/api/admin/contract-templates/${id}`, { method: 'DELETE' }, true);
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    } catch {
      // ignora
    }
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="flex items-center gap-2 font-bold text-white">
        <FileText className="h-5 w-5 text-amber-400" aria-hidden="true" /> Plantillas de acuerdos y contratos
      </h2>
      <p className="mt-1 text-sm text-zinc-400">
        Variables disponibles: {'{cliente}'}, {'{servicio}'}, {'{fecha}'}, {'{monto}'}, {'{entregables}'}, {'{negocio}'}.
      </p>

      <form onSubmit={create} className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="tpl-contract-name" className="block text-xs font-semibold text-zinc-300">Nombre de plantilla</label>
            <input
              id="tpl-contract-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Acuerdo de boda"
              className="mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="tpl-contract-pkg" className="block text-xs font-semibold text-zinc-300">Servicio asociado (opcional)</label>
            <select
              id="tpl-contract-pkg"
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            >
              <option value="">Cualquier servicio</option>
              {packages.map((p) => (
                <option key={p.id} value={String(p.id)}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="tpl-contract-body" className="block text-xs font-semibold text-zinc-300">Texto del acuerdo</label>
          <textarea
            id="tpl-contract-body"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-sm text-white"
          />
        </div>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> {busy ? 'Guardando…' : 'Guardar plantilla'}
        </button>
      </form>

      {templates.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-zinc-800 pt-4">
          {templates.map((tpl) => {
            const pkgName = packages.find((p) => p.id === tpl.package_id)?.name;
            return (
              <li key={tpl.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">{tpl.name}</p>
                  {pkgName && <p className="text-xs text-zinc-400">{pkgName}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void remove(tpl.id)}
                  aria-label={`Eliminar plantilla ${tpl.name}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-red-300 hover:bg-red-500/10"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
