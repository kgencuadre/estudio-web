import { DIAS } from '../agenda/horario';
import { fill, type Words } from '../../lib/terms';
import { MIN_CLAVE, type Estado, type Formulario } from './datos';

const campo = 'mt-1 min-h-12 w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-white focus:border-amber-400 focus:outline-none';
const etiqueta = 'block text-sm font-semibold text-zinc-300';

type Props = { f: Formulario; cambiar: (parcial: Partial<Formulario>) => void; words: Words };

type TextoProps = { label: string; value: string; onChange: (v: string) => void; type?: string; max?: number; placeholder?: string; auto?: string; inputMode?: 'numeric' | 'tel' | 'email' | 'decimal' };

function Texto({ label, value, onChange, type = 'text', max = 180, placeholder, auto, inputMode }: TextoProps) {
  return (
    <label className={etiqueta}>{label}
      <input className={campo} type={type} value={value} maxLength={max} placeholder={placeholder} autoComplete={auto} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function PasoRubro({ f, cambiar, rubros }: Props & { rubros: Estado['rubros'] }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm text-zinc-400">Cambia los textos, los campos y el menú. Puedes repetirlo cuando quieras: no se borra nada tuyo.</legend>
      {rubros.map((r) => (
        <label key={r.id} className={`flex min-h-14 items-center gap-3 rounded-2xl border px-4 text-base font-semibold text-white ${f.rubro === r.id ? 'border-amber-400 bg-amber-400/10' : 'border-zinc-700'}`}>
          <input type="radio" name="rubro" className="h-5 w-5 accent-amber-400" checked={f.rubro === r.id} onChange={() => cambiar({ rubro: r.id })} />
          {r.name}
        </label>
      ))}
    </fieldset>
  );
}

export function PasoNegocio({ f, cambiar }: Props) {
  return (
    <>
      <Texto label="Nombre" max={120} value={f.studio_name} onChange={(studio_name) => cambiar({ studio_name })} />
      <Texto label="Teléfono (opcional)" type="tel" max={80} value={f.contact_phone} onChange={(contact_phone) => cambiar({ contact_phone })} />
      <Texto label="Correo (opcional)" type="email" value={f.contact_email} onChange={(contact_email) => cambiar({ contact_email })} />
      <Texto label="Dirección (opcional)" max={200} value={f.address} onChange={(address) => cambiar({ address })} />
    </>
  );
}

export function PasoHorario({ f, cambiar }: Props) {
  const alternar = (dia: string) => cambiar({ dias: f.dias.includes(dia) ? f.dias.filter((d) => d !== dia) : [...f.dias, dia].sort() });
  return (
    <>
      <fieldset>
        <legend className={etiqueta}>Días que atiendes</legend>
        <div className="mt-1 grid grid-cols-2 gap-x-3">
          {DIAS.map((nombre, i) => (
            <label key={nombre} className="flex min-h-11 items-center gap-3 text-base text-zinc-200">
              <input type="checkbox" className="h-5 w-5 accent-amber-400" checked={f.dias.includes(String(i + 1))} onChange={() => alternar(String(i + 1))} />
              {nombre}
            </label>
          ))}
        </div>
      </fieldset>
      <Texto label="Horas que ofreces, separadas por comas" max={400} value={f.booking_times} onChange={(booking_times) => cambiar({ booking_times })} />
    </>
  );
}

export function PasoServicio({ f, cambiar, words }: Props) {
  return (
    <>
      <p className="text-sm text-zinc-400">{fill('Si lo dejas vacío, quedan {servicios} de ejemplo que puedes editar.', words)}</p>
      <Texto label={fill('Tu primer {servicio}', words)} max={120} value={f.servicio} onChange={(servicio) => cambiar({ servicio })} />
      <Texto label="Precio" inputMode="decimal" max={12} value={f.precio} onChange={(precio) => cambiar({ precio: precio.replace(/[^\d.]/g, '') })} />
    </>
  );
}

export function PasoClave({ f, cambiar }: Props) {
  return (
    <>
      <p className="text-sm text-zinc-400">Cambia la que te dio el instalador por una tuya (mínimo {MIN_CLAVE} caracteres). Déjalo vacío para conservarla.</p>
      <Texto label="Contraseña actual" type="password" auto="current-password" value={f.actual} onChange={(actual) => cambiar({ actual })} />
      <Texto label="Contraseña nueva" type="password" auto="new-password" max={128} value={f.nueva} onChange={(nueva) => cambiar({ nueva })} />
      <Texto label="Repite la nueva" type="password" auto="new-password" max={128} value={f.repetida} onChange={(repetida) => cambiar({ repetida })} />
    </>
  );
}
