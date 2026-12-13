import type React from 'react';
import { TRIGGER_OPTIONS } from './catalogo';

interface Props {
  setShowNewForm: (show: boolean) => void;
  newName: string;
  setNewName: (value: string) => void;
  newDesc: string;
  setNewDesc: (value: string) => void;
  newTrigger: string;
  setNewTrigger: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function NuevoFlujo({ setShowNewForm, newName, setNewName, newDesc, setNewDesc, newTrigger, setNewTrigger, onSubmit }: Props) {
  return (
    <form
      onSubmit={onSubmit}
      className="grid gap-4 rounded-2xl border border-amber-400/40 bg-zinc-900/90 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3"
    >
      <p className="text-xs leading-5 text-zinc-400 sm:col-span-2 lg:col-span-3">
        El nuevo flujo se guardará pausado. Añade al menos una acción, pruébalo y luego actívalo.
      </p>
      <div>
        <label className="mb-1 block text-xs font-medium text-zinc-300">Nombre del flujo *</label>
        <input
          type="text"
          required
          aria-label="Nombre del flujo"
          placeholder="Ej: Confirmar Book Profesional por WhatsApp"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-zinc-300">Cuándo se inicia</label>
        <select
          aria-label="Cuándo se inicia"
          value={newTrigger}
          onChange={(e) => setNewTrigger(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
        >
          {TRIGGER_OPTIONS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-zinc-300">Descripción (opcional)</label>
        <input
          type="text"
          aria-label="Descripción"
          placeholder="Qué hace este flujo..."
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
        />
      </div>
      <div className="flex flex-col-reverse justify-end gap-2 sm:col-span-2 sm:flex-row lg:col-span-3">
        <button
          type="button"
          onClick={() => setShowNewForm(false)}
          className="min-h-11 rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
        >
          Crear pausado
        </button>
      </div>
    </form>
  );
}
