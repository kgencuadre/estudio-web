import { useEffect, useState } from 'react';
import { Clock, MessageSquare } from 'lucide-react';
import { apiFetch } from '../../api';

interface FunnelItem {
  id: number;
  contact_name: string;
  phone: string;
  channel: string;
  sales_stage: string;
  updated_at: string;
  cold: boolean;
}

interface FunnelResponse {
  items: FunnelItem[];
  cold_chats: FunnelItem[];
}

const STAGES: { key: string; label: string }[] = [
  { key: 'nuevo', label: 'Nuevo' },
  { key: 'interesado', label: 'Interesado' },
  { key: 'cotizado', label: 'Cotizado' },
  { key: 'ganado', label: 'Ganado' },
  { key: 'perdido', label: 'Perdido' },
];

export function SeguimientoTab({ onOpenChat }: { onOpenChat: (conversationId: number) => void }) {
  const [items, setItems] = useState<FunnelItem[]>([]);
  const [coldChats, setColdChats] = useState<FunnelItem[]>([]);
  const [dragId, setDragId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const data = await apiFetch<FunnelResponse>('/api/admin/sales-funnel', {}, true);
      setItems(data.items);
      setColdChats(data.cold_chats);
    } catch {
      // Silencioso en render sin sesión
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const moveStage = async (conversationId: number, stage: string) => {
    setBusy(true);
    try {
      await apiFetch(
        `/api/admin/inbox/conversations/${conversationId}/care`,
        { method: 'PUT', body: JSON.stringify({ sales_stage: stage }) },
        true,
      );
      await load();
    } finally {
      setBusy(false);
      setDragId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Chats que se enfriaron */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-white">
          <Clock className="h-4 w-4 text-amber-400" /> Chats que se enfriaron ({coldChats.length})
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          Conversaciones abiertas sin actividad reciente (más de 48 horas).
        </p>
        {coldChats.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">No hay chats enfriados por ahora.</p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {coldChats.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 rounded-ui border border-zinc-800 bg-zinc-950 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{c.contact_name}</p>
                  <p className="text-xs text-zinc-400">
                    {c.channel} · {c.sales_stage}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenChat(c.id)}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-ui bg-amber-400 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Abrir
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Embudo por etapas */}
      <section className="grid gap-3 md:grid-cols-5">
        {STAGES.map((stage) => {
          const cards = items.filter((item) => (item.sales_stage || 'nuevo') === stage.key);
          return (
            <div
              key={stage.key}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragId !== null) void moveStage(dragId, stage.key);
              }}
              className="flex flex-col gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-900 p-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-white">{stage.label}</h4>
                <span className="rounded-ui-sm bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">{cards.length}</span>
              </div>

              {cards.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-500">Sin chats</p>
              ) : (
                cards.map((card) => (
                  <div
                    key={card.id}
                    draggable
                    onDragStart={() => setDragId(card.id)}
                    className="space-y-2 rounded-ui border border-zinc-800 bg-zinc-950 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenChat(card.id)}
                        className="min-h-11 text-left text-sm font-medium text-white hover:text-amber-300"
                      >
                        {card.contact_name}
                      </button>
                      <span className="shrink-0 text-xs text-zinc-400">{card.channel}</span>
                    </div>

                    <select
                      aria-label={`Etapa de ${card.contact_name}`}
                      disabled={busy}
                      value={card.sales_stage || 'nuevo'}
                      onChange={(e) => void moveStage(card.id, e.target.value)}
                      className="min-h-11 w-full rounded-ui border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-200 focus:border-amber-400 focus:outline-none"
                    >
                      {STAGES.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
