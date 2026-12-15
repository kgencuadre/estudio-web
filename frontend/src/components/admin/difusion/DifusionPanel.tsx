import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { apiFetch } from '../../../api';

interface Campana {
  id: number;
  name: string;
  label_filter: string;
  status: string;
  estimated_cost_usd: number;
  sent_count: number;
  failed_count: number;
  skipped_opt_out: number;
}

export function DifusionPanel() {
  const [items, setItems] = useState<Campana[]>([]);
  const [name, setName] = useState('');
  const [label, setLabel] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setItems(await apiFetch<Campana[]>('/api/whatsapp/broadcasts', {}, true));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las difusiones.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const createAndSend = async () => {
    setError('');
    try {
      const created = await apiFetch<Campana>(
        '/api/whatsapp/broadcasts',
        { method: 'POST', body: JSON.stringify({ name, label_filter: label, template_id: Number(templateId) }) },
        true,
      );
      await apiFetch(`/api/whatsapp/broadcasts/${created.id}/send`, { method: 'POST' }, true);
      setName('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar la difusión.');
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-sm text-zinc-200">
      <h3 className="font-semibold text-white">Difusiones por etiqueta</h3>
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      <div className="grid gap-2 sm:grid-cols-4">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de campaña" className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs text-white" />
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Etiqueta (ej. VIP)" className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs text-white" />
        <input value={templateId} onChange={(e) => setTemplateId(e.target.value)} placeholder="ID plantilla aprobada" className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs text-white" />
        <button type="button" onClick={() => void createAndSend()} disabled={!name.trim() || !templateId.trim()} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-medium text-zinc-950 disabled:opacity-40">
          <Send className="h-4 w-4" /> Enviar difusión
        </button>
      </div>
      <div className="space-y-2">
        {items.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs">
            <span className="font-medium text-white">{c.name} ({c.label_filter || 'Todos'})</span>
            <span className="text-zinc-400">Estado: {c.status} · Enviados: {c.sent_count} · Bajas saltadas: {c.skipped_opt_out} · Costo est.: ${c.estimated_cost_usd.toFixed(2)} USD</span>
          </div>
        ))}
      </div>
    </section>
  );
}
