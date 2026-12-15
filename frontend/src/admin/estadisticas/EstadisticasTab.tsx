import { useEffect, useState } from 'react';
import { BarChart3, Clock, DollarSign, MessageSquare, TrendingUp } from 'lucide-react';
import { apiFetch } from '../../api';
import { FinanzasPanel } from './FinanzasPanel';

interface BusinessStats {
  total_chats: number;
  chats_by_ai: number;
  chats_by_human: number;
  won_chats: number;
  conversion_rate: number;
  avg_response_seconds: number;
  total_revenue: number;
  pending_revenue: number;
  top_services: { name: string; count: number }[];
}

function money(val: number): string {
  return '$' + Math.round(val).toLocaleString('es-CL');
}

export function EstadisticasTab() {
  const [data, setData] = useState<BusinessStats | null>(null);

  useEffect(() => {
    void apiFetch<BusinessStats>('/api/admin/business-stats', {}, true)
      .then(setData)
      .catch(() => {});
  }, []);

  if (!data) {
    return <p className="text-sm text-zinc-400">Cargando números del negocio...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <p className="flex items-center gap-2 text-xs text-zinc-400">
            <Clock className="h-4 w-4 text-amber-400" /> Tiempo de respuesta
          </p>
          <p className="mt-2 text-2xl font-bold text-white">{data.avg_response_seconds} s</p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <p className="flex items-center gap-2 text-xs text-zinc-400">
            <MessageSquare className="h-4 w-4 text-amber-400" /> Chats atendidos
          </p>
          <p className="mt-2 text-2xl font-bold text-white">{data.total_chats}</p>
          <p className="mt-1 text-xs text-zinc-400">
            IA: {data.chats_by_ai} · Persona: {data.chats_by_human}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <p className="flex items-center gap-2 text-xs text-zinc-400">
            <TrendingUp className="h-4 w-4 text-emerald-400" /> Conversión
          </p>
          <p className="mt-2 text-2xl font-bold text-white">{data.conversion_rate} %</p>
          <p className="mt-1 text-xs text-zinc-400">{data.won_chats} ganados</p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <p className="flex items-center gap-2 text-xs text-zinc-400">
            <DollarSign className="h-4 w-4 text-emerald-400" /> Ingresos cobrados
          </p>
          <p className="mt-2 text-2xl font-bold text-white">{money(data.total_revenue)}</p>
          <p className="mt-1 text-xs text-zinc-400">Por cobrar: {money(data.pending_revenue)}</p>
        </div>
      </div>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-white">
          <BarChart3 className="h-4 w-4 text-amber-400" /> Servicios más pedidos
        </h3>
        {data.top_services.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">Aún no hay pedidos registrados.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {data.top_services.map((srv) => (
              <div
                key={srv.name}
                className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm"
              >
                <span className="font-medium text-white">{srv.name}</span>
                <span className="rounded-lg bg-zinc-800 px-2.5 py-0.5 text-xs text-amber-300">{srv.count}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <FinanzasPanel />
    </div>
  );
}
