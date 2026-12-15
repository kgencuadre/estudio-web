import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { t } from '../../lib/terms';
import { getRules, saveRule } from './api';
import type { BoardRule } from './types';

export default function ReglasTablero({ onClose }: { onClose: () => void }) {
  const [rules, setRules] = useState<BoardRule[]>([]);
  const [selectedColId, setSelectedColId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void getRules().then((res) => {
      setRules(res.rules);
      if (res.rules[0]) setSelectedColId(res.rules[0].column_id);
    });
  }, []);

  const active = rules.find((r) => r.column_id === selectedColId);

  const patchActive = (patch: Partial<BoardRule>) => {
    if (!active) return;
    setRules((prev) => prev.map((r) => (r.column_id === active.column_id ? { ...r, ...patch } : r)));
  };

  const handleSave = async () => {
    if (!active) return;
    setSaving(true);
    try {
      await saveRule(active.column_id, {
        enabled: active.enabled,
        notify_client: active.notify_client,
        require_confirm: active.require_confirm,
        client_message: active.client_message,
        notify_assignee: active.notify_assignee,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reglas del tablero"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-900 p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-white">Reglas al mover tarjetas</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar reglas"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {active && (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
              Columna destino
              <select
                value={active.column_id}
                onChange={(e) => setSelectedColId(Number(e.target.value))}
                className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              >
                {rules.map((r) => (
                  <option key={r.column_id} value={r.column_id}>
                    {r.column_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="min-h-[44px] flex items-center gap-3 rounded-ui-sm border border-zinc-800 bg-zinc-950 px-3 text-sm text-white cursor-pointer">
              <input
                type="checkbox"
                checked={active.enabled}
                onChange={(e) => patchActive({ enabled: e.target.checked })}
                className="h-5 w-5 accent-amber-400"
              />
              Regla encendida para esta columna
            </label>

            <label className="min-h-[44px] flex items-center gap-3 rounded-ui-sm border border-zinc-800 bg-zinc-950 px-3 text-sm text-white cursor-pointer">
              <input
                type="checkbox"
                checked={active.notify_assignee}
                onChange={(e) => patchActive({ notify_assignee: e.target.checked })}
                className="h-5 w-5 accent-amber-400"
              />
              Enviar aviso push al responsable asignado
            </label>

            <label className="min-h-[44px] flex items-center gap-3 rounded-ui-sm border border-zinc-800 bg-zinc-950 px-3 text-sm text-white cursor-pointer">
              <input
                type="checkbox"
                checked={active.notify_client}
                onChange={(e) => patchActive({ notify_client: e.target.checked })}
                className="h-5 w-5 accent-amber-400"
              />
              {t('Avisar {al|a la cliente} por su canal')}
            </label>

            {active.notify_client && (
              <>
                <label className="min-h-[44px] flex items-center gap-3 rounded-ui-sm border border-zinc-800 bg-zinc-950 px-3 text-sm text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active.require_confirm}
                    onChange={(e) => patchActive({ require_confirm: e.target.checked })}
                    className="h-5 w-5 accent-amber-400"
                  />
                  Pedir confirmación antes de enviar el aviso
                </label>

                <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
                  Mensaje (usa {'{name}'}, {'{title}'}, {'{column}'})
                  <textarea
                    rows={3}
                    value={active.client_message}
                    onChange={(e) => patchActive({ client_message: e.target.value })}
                    className="rounded-ui-sm border border-zinc-700 bg-zinc-950 p-3 text-sm text-white"
                  />
                </label>
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-ui-sm bg-zinc-800 px-4 text-sm font-medium text-zinc-200 hover:bg-zinc-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="min-h-[44px] rounded-ui-sm bg-amber-400 px-4 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
              >
                {saving ? 'Guardando…' : 'Guardar regla'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
