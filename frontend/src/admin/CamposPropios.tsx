import { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import type { Extra, FieldSpec } from '../types';

type Entity = 'client' | 'appointment';

const BOX = 'w-full min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white';

/** Campos que define el rubro del negocio. */
function useCampos(entity: Entity) {
  const [campos, setCampos] = useState<FieldSpec[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let vigente = true;
    apiFetch<Record<Entity, FieldSpec[]>>('/api/admin/custom-fields', {}, true)
      .then((todos) => vigente && setCampos(todos[entity]))
      .catch((err: unknown) => {
        console.warn('No se cargaron los campos del rubro.', err);
        if (vigente) setError('No se pudieron cargar los datos adicionales. Cierra y vuelve a abrir.');
      });
    return () => { vigente = false; };
  }, [entity]);
  return { campos, error };
}

interface CampoProps {
  campo: FieldSpec;
  valor: Extra[string] | undefined;
  onChange: (valor: string | boolean) => void;
}

function Campo({ campo, valor, onChange }: CampoProps) {
  const nombre = campo.required ? `${campo.label} *` : campo.label;
  if (campo.type === 'boolean') {
    return (
      <label className="flex min-h-11 items-center gap-2 text-sm text-zinc-200">
        <input type="checkbox" required={campo.required} checked={valor === true} onChange={(e) => onChange(e.target.checked)} /> {nombre}
      </label>
    );
  }
  const comun = { className: BOX, required: campo.required, value: String(valor ?? '') };
  return (
    <label className={`block space-y-1 text-xs text-zinc-400 ${campo.type === 'longtext' ? 'col-span-2' : ''}`}>
      <span>{nombre}</span>
      {campo.type === 'longtext' ? (
        <textarea {...comun} rows={2} onChange={(e) => onChange(e.target.value)} />
      ) : campo.type === 'select' ? (
        <select {...comun} onChange={(e) => onChange(e.target.value)}>
          <option value="">Elegir…</option>
          {campo.options.map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
        </select>
      ) : (
        <input {...comun} type={campo.type} step={campo.type === 'number' ? 'any' : undefined} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

export function CamposPropios({ entity, values, onChange }: { entity: Entity; values: Extra; onChange: (values: Extra) => void }) {
  const { campos, error } = useCampos(entity);
  if (error) return <p role="alert" className="text-sm text-red-300">{error}</p>;
  if (!campos.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3">
      {campos.map((campo) => (
        <Campo key={campo.key} campo={campo} valor={values[campo.key]} onChange={(valor) => onChange({ ...values, [campo.key]: valor })} />
      ))}
    </div>
  );
}

/** Lo ya guardado, para leer en la ficha. */
export function DatosPropios({ entity, values }: { entity: Entity; values: Extra }) {
  const { campos, error } = useCampos(entity);
  const llenos = campos.filter((campo) => values[campo.key] !== undefined && values[campo.key] !== null);
  if (error) return <p role="alert" className="text-sm text-red-300">{error}</p>;
  if (!llenos.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
      {llenos.map((campo) => (
        <div key={campo.key} className={campo.type === 'longtext' ? 'col-span-2' : ''}>
          <dt className="text-xs text-zinc-400">{campo.label}</dt>
          <dd className="whitespace-pre-wrap break-words text-zinc-200">
            {campo.type === 'boolean' ? (values[campo.key] ? 'Sí' : 'No') : String(values[campo.key])}
          </dd>
        </div>
      ))}
    </dl>
  );
}
