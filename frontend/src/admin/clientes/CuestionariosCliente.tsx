import { useEffect, useState } from 'react';
import { Check, ClipboardPlus, Copy, ExternalLink } from 'lucide-react';
import { apiFetch } from '../../api';

interface QItem {
  id: number;
  token: string;
  title: string;
  status: 'pendiente' | 'respondido';
  fields: { key: string; label: string }[];
  answers: Record<string, string>;
  url: string;
}

interface QTemplate {
  id: number;
  name: string;
}

export function CuestionariosCliente({ clientId }: { clientId: number }) {
  const [items, setItems] = useState<QItem[]>([]);
  const [templates, setTemplates] = useState<QTemplate[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    void Promise.all([
      apiFetch<QItem[]>(`/api/admin/questionnaires?client_id=${clientId}`, {}, true),
      apiFetch<QTemplate[]>('/api/admin/questionnaire-templates', {}, true),
    ]).then(([rows, tpls]) => {
      setItems(rows);
      setTemplates(tpls);
      if (tpls.length > 0) setTemplateId(String(tpls[0].id));
    }).catch(() => {});
  }, [clientId]);

  const create = async () => {
    if (!templateId) return;
    setCreating(true);
    try {
      const created = await apiFetch<QItem>('/api/admin/questionnaires', {
        method: 'POST',
        body: JSON.stringify({ client_id: clientId, template_id: Number(templateId) }),
      }, true);
      setItems((prev) => (prev.some((x) => x.id === created.id) ? prev : [created, ...prev]));
    } finally {
      setCreating(false);
    }
  };

  const copyLink = async (item: QItem) => {
    await navigator.clipboard?.writeText(`${window.location.origin}${item.url}`).catch(() => {});
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId((c) => (c === item.id ? null : c)), 1800);
  };

  return (
    <section aria-label="Cuestionarios" className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-sm">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Cuestionarios previos</h4>
      {templates.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Plantilla de cuestionario"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="min-h-11 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white"
          >
            {templates.map((t) => <option key={t.id} value={String(t.id)}>{t.name}</option>)}
          </select>
          <button
            type="button"
            onClick={() => void create()}
            disabled={creating}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-zinc-800 px-3 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
          >
            <ClipboardPlus className="h-4 w-4" aria-hidden="true" /> {creating ? 'Creando…' : 'Generar enlace'}
          </button>
        </div>
      )}
      {items.length === 0 ? (
        <p className="text-xs text-zinc-400">Sin cuestionarios asignados todavía.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((q) => (
            <li key={q.id} className="space-y-1.5 rounded-lg border border-zinc-800 px-2.5 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-white">{q.title}</p>
                  <p className="text-xs text-zinc-400">{q.status === 'respondido' ? 'Respondido' : 'Pendiente de respuesta'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyLink(q)}
                  aria-label={`Copiar enlace de ${q.title}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                >
                  {copiedId === q.id ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                </button>
                <a
                  href={q.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Abrir cuestionario ${q.title}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300 hover:bg-amber-400/30"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
              {q.status === 'respondido' && q.fields.length > 0 && (
                <dl className="space-y-1 border-t border-zinc-800 pt-1.5 text-xs">
                  {q.fields.map((f) => (
                    <div key={f.key}>
                      <dt className="text-zinc-400">{f.label}</dt>
                      <dd className="text-zinc-100">{q.answers[f.key] || '—'}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
