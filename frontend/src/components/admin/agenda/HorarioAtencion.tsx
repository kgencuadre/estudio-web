import { ChevronDown, Clock, X } from 'lucide-react';
import { useState } from 'react';
import { DIAS, HORAS_POR_DEFECTO, diasDeAtencion, lista, useHorario, type Horario } from '../../../admin/agenda/horario';
import { longDate } from '../../portal/format';

const campo = 'min-h-11 w-full min-w-0 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-white';

function Formulario({ inicial, guardar }: { inicial: Horario; guardar: (h: Horario) => Promise<void> }) {
  const [horas, setHoras] = useState(inicial.booking_times || HORAS_POR_DEFECTO);
  const [dias, setDias] = useState(() => diasDeAtencion(inicial.booking_weekdays));
  const [bloqueados, setBloqueados] = useState(() => lista(inicial.booking_blocked_dates));
  const [nuevo, setNuevo] = useState('');
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');

  const alternar = (dia: string) => setDias(dias.includes(dia) ? dias.filter((d) => d !== dia) : [...dias, dia].sort());
  const bloquear = () => {
    if (!nuevo) return;
    setBloqueados([...new Set([...bloqueados, nuevo])].sort());
    setNuevo('');
  };
  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    setAviso('');
    setError('');
    if (!dias.length) return setError('Marca al menos un día de atención.');
    try {
      await guardar({ booking_times: horas, booking_weekdays: dias.join(','), booking_blocked_dates: bloqueados.join(', ') });
      setAviso('Horario guardado');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el horario.');
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4 border-t border-zinc-800 p-3 sm:p-4">
      <fieldset>
        <legend className="mb-1 text-xs font-semibold text-zinc-300">Días que atiendes</legend>
        <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-4">
          {DIAS.map((nombre, indice) => (
            <label key={nombre} className="flex min-h-11 items-center gap-2 text-sm text-zinc-200">
              <input type="checkbox" className="h-5 w-5 accent-amber-400" checked={dias.includes(String(indice + 1))} onChange={() => alternar(String(indice + 1))} />
              {nombre}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block space-y-1 text-xs font-semibold text-zinc-300">Horas que se ofrecen
        <input className={campo} value={horas} maxLength={400} onChange={(e) => setHoras(e.target.value)} />
        <span className="block font-normal text-zinc-400">Separadas por comas, por ejemplo 10:00, 15:30.</span>
      </label>
      <div className="space-y-2">
        <div className="flex items-end gap-2">
          <label className="block min-w-0 flex-1 space-y-1 text-xs font-semibold text-zinc-300">Bloquear un día
            <input type="date" className={campo} value={nuevo} onChange={(e) => setNuevo(e.target.value)} />
          </label>
          <button type="button" onClick={bloquear} className="min-h-11 rounded-xl border border-zinc-700 px-4 text-sm text-zinc-200 hover:bg-zinc-800">Bloquear</button>
        </div>
        {bloqueados.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {bloqueados.map((fecha) => (
              <li key={fecha}>
                <button type="button" aria-label={`Desbloquear ${longDate(fecha)}`} onClick={() => setBloqueados(bloqueados.filter((f) => f !== fecha))} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 px-3 text-xs text-zinc-200 hover:bg-zinc-800">
                  {longDate(fecha)} <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {aviso && <p role="status" className="text-sm text-emerald-300">{aviso}</p>}
      <button type="submit" className="min-h-11 w-full rounded-xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950 hover:bg-amber-300 sm:w-auto">Guardar horario</button>
    </form>
  );
}

function Contenido() {
  const { horario, error, guardar } = useHorario();
  if (error) return <p role="alert" className="border-t border-zinc-800 p-4 text-sm text-red-300">{error}</p>;
  if (!horario) return <p className="border-t border-zinc-800 p-4 text-sm text-zinc-400">Cargando…</p>;
  return <Formulario inicial={horario} guardar={guardar} />;
}

export function HorarioAtencion() {
  const [abierto, setAbierto] = useState(false);
  return (
    <section aria-label="Horario de atención" className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className="flex min-h-12 w-full items-center gap-2 px-4 text-left text-sm font-bold text-white hover:bg-zinc-800/50">
        <Clock className="h-4 w-4 text-amber-300" /> <span className="flex-1">Horario de atención</span>
        <ChevronDown className={`h-4 w-4 text-zinc-400 transition ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && <Contenido />}
    </section>
  );
}
