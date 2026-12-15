import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { t } from '../../lib/terms';
import { getTemplates, saveTemplate } from './api';
import type { ServiceTemplate } from './types';

export default function PlantillasServicio({ onClose }: { onClose: () => void }) {
  const [templates, setTemplates] = useState<ServiceTemplate[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [tasks, setTasks] = useState<string[]>([]);
  const [newTask, setNewTask] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void getTemplates().then((res) => {
      setTemplates(res.templates);
      if (res.templates[0]) {
        setSelectedId(res.templates[0].package_id);
        setTasks(res.templates[0].checklist_template);
      }
    });
  }, []);

  const handleSelect = (id: number) => {
    setSelectedId(id);
    const found = templates.find((item) => item.package_id === id);
    setTasks(found ? [...found.checklist_template] : []);
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newTask.trim();
    if (!val) return;
    setTasks((prev) => [...prev, val]);
    setNewTask('');
  };

  const handleShift = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= tasks.length) return;
    const next = [...tasks];
    [next[idx], next[target]] = [next[target], next[idx]];
    setTasks(next);
  };

  const handleSave = async () => {
    if (!selectedId) return;
    setSaving(true);
    try {
      const updated = await saveTemplate(selectedId, tasks);
      setTemplates((prev) => prev.map((item) => (item.package_id === selectedId ? updated : item)));
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('Plantillas de tareas por {servicio}')}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-900 p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-white">{t('Plantillas por {servicio}')}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar plantillas"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {templates.length === 0 ? (
          <p className="text-sm text-zinc-300">{t('No hay {servicios} activos todavía.')}</p>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-200">
              {t('{Servicio}')}
              <select
                value={selectedId ?? ''}
                onChange={(e) => handleSelect(Number(e.target.value))}
                className="min-h-[44px] rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              >
                {templates.map((item) => (
                  <option key={item.package_id} value={item.package_id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col gap-2">
              {tasks.map((task, idx) => (
                <div key={`${task}-${idx}`} className="flex items-center gap-2 rounded-ui-sm border border-zinc-800 bg-zinc-950 px-3 py-1">
                  <span className="flex-1 text-sm text-white break-words">{task}</span>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleShift(idx, -1)}
                    aria-label={`Subir tarea ${task}`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === tasks.length - 1}
                    onClick={() => handleShift(idx, 1)}
                    aria-label={`Bajar tarea ${task}`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTasks((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Quitar tarea ${task}`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm text-rose-300 hover:bg-zinc-800"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddTask} className="flex items-center gap-2">
              <input
                type="text"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Nueva tarea tipo"
                aria-label="Nueva tarea tipo"
                className="min-h-[44px] flex-1 rounded-ui-sm border border-zinc-700 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-400"
              />
              <button
                type="submit"
                aria-label="Agregar tarea a la plantilla"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-ui-sm bg-zinc-800 text-white hover:bg-zinc-700"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>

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
                {saving ? 'Guardando…' : 'Guardar plantilla'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
