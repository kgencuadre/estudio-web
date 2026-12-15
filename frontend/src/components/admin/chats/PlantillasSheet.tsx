import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Send, X } from 'lucide-react';
import { apiFetch } from '../../../api';

export interface Plantilla {
  id: number;
  name: string;
  category: string;
  language: string;
  body: string;
  status: string;
}

type Props = {
  convId: number;
  onClose: () => void;
  onSent: () => void;
};

const ESTADO_LABEL: Record<string, string> = {
  APPROVED: 'Aprobada',
  PENDING: 'Pendiente',
  REJECTED: 'Rechazada',
};

export function PlantillasSheet({ convId, onClose, onSent }: Props) {
  const [items, setItems] = useState<Plantilla[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [paramsText, setParamsText] = useState('');
  const [error, setError] = useState('');

  const load = async (sync = false) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<Plantilla[]>(sync ? '/api/whatsapp/templates/sync' : '/api/whatsapp/templates', sync ? { method: 'POST' } : {}, true);
      setItems(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las plantillas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, []);

  const create = async () => {
    setError('');
    try {
      await apiFetch('/api/whatsapp/templates', { method: 'POST', body: JSON.stringify({ name, body, category: 'UTILITY' }) }, true);
      setName('');
      setBody('');
      await load(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la plantilla.');
    }
  };

  const sendingRef = useRef(false);
  const send = async (tplId: number) => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setError('');
    const params = paramsText.split(',').map((s) => s.trim()).filter(Boolean);
    try {
      await apiFetch(`/api/whatsapp/conversations/${convId}/template`, { method: 'POST', body: JSON.stringify({ template_id: tplId, params }) }, true);
      onSent();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar la plantilla.');
    } finally {
      sendingRef.current = false;
    }
  };

  return (
    <div className="border-t border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-200">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-semibold text-white">Plantillas de WhatsApp</p>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => void load(true)} aria-label="Actualizar estado de plantillas" className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-zinc-700 px-3 text-xs text-zinc-200 hover:bg-zinc-800">
            <RefreshCw className="h-4 w-4" /> Actualizar
          </button>
          <button type="button" onClick={onClose} aria-label="Cerrar plantillas" className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-700 text-zinc-300">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && <p role="alert" className="mb-2 text-xs text-red-400">{error}</p>}

      <div className="mb-2">
        <input value={paramsText} onChange={(e) => setParamsText(e.target.value)} placeholder="Variables separadas por coma (ej. Ana, mañana 10:00)" className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-white" />
      </div>

      <div className="max-h-40 space-y-1.5 overflow-y-auto">
        {loading ? <p className="text-zinc-400">Cargando...</p> : items.length === 0 ? <p className="text-zinc-400">Sin plantillas todavía.</p> : items.map((t) => (
          <div key={t.id} className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900 p-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-white">{t.name} · <span className={t.status === 'APPROVED' ? 'text-emerald-400' : 'text-amber-300'}>{ESTADO_LABEL[t.status] || t.status}</span></p>
              <p className="line-clamp-2 text-zinc-400">{t.body}</p>
            </div>
            <button type="button" disabled={t.status !== 'APPROVED'} onClick={() => void send(t.id)} aria-label={`Enviar plantilla ${t.name}`} className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-3 font-medium text-zinc-950 disabled:opacity-40">
              <Send className="h-4 w-4" /> Enviar
            </button>
          </div>
        ))}
      </div>

      <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre (ej. recordatorio)" className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-white" />
        <input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Texto con {{1}}" className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-white" />
        <button type="button" onClick={() => void create()} disabled={!name.trim() || !body.trim()} className="min-h-[44px] rounded-lg border border-zinc-600 bg-zinc-800 px-3 font-medium text-white disabled:opacity-40">Crear plantilla</button>
      </div>
    </div>
  );
}
