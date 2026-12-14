import { useState, type FormEvent } from 'react';
import { fill } from '../../lib/terms';
import { cambiarClave, falta, formularioDe, guardar, type Estado, type Formulario } from './datos';
import { PasoClave, PasoHorario, PasoNegocio, PasoRubro, PasoServicio } from './Pasos';

const TITULOS = ['¿A qué se dedica {el|la negocio}?', 'Datos {del|de la negocio}', 'Horario de atención', 'Para empezar', 'Tu contraseña'];
const PASOS = [PasoRubro, PasoNegocio, PasoHorario, PasoServicio, PasoClave];

export function Bienvenida({ estado, cerrar }: { estado: Estado; cerrar: () => void }) {
  const [f, setF] = useState<Formulario>(() => formularioDe(estado));
  const [paso, setPaso] = useState(0);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const words = estado.rubros.find((r) => r.id === f.rubro)?.words ?? {};
  const ultimo = paso === TITULOS.length - 1;
  const Paso = PASOS[paso];
  const cambiar = (parcial: Partial<Formulario>) => { setF((previo) => ({ ...previo, ...parcial })); setError(''); };

  const seguir = async (event: FormEvent) => {
    event.preventDefault();
    const problema = falta(paso, f);
    if (problema) return setError(problema);
    if (!ultimo) return setPaso(paso + 1);
    setGuardando(true);
    try {
      if (f.nueva) {
        await cambiarClave(f);
        cambiar({ actual: '', nueva: '', repetida: '' });
      }
      await guardar(f);
      // Recargar: las palabras y el menú del rubro se leen al abrir.
      window.location.assign('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
      setGuardando(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="bienvenida-titulo" className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950 px-4 py-6 text-zinc-100">
      <form noValidate onSubmit={seguir} className="mx-auto flex min-h-full w-full max-w-md flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-zinc-400">Paso {paso + 1} de {TITULOS.length}</p>
          <button type="button" onClick={cerrar} className="min-h-11 px-2 text-sm text-zinc-400 underline">Ahora no</button>
        </div>
        <h1 id="bienvenida-titulo" className="text-2xl font-bold text-white">{fill(TITULOS[paso], words)}</h1>
        <Paso f={f} cambiar={cambiar} words={words} rubros={estado.rubros} />
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <div className="mt-auto flex gap-3 pt-2">
          {paso > 0 && <button type="button" onClick={() => { setPaso(paso - 1); setError(''); }} className="min-h-12 rounded-xl border border-zinc-700 px-5 text-base text-white">Atrás</button>}
          <button type="submit" disabled={guardando} className="min-h-12 flex-1 rounded-xl bg-amber-400 px-5 text-base font-semibold text-zinc-950 disabled:opacity-50">
            {ultimo ? (guardando ? 'Guardando…' : 'Terminar') : 'Siguiente'}
          </button>
        </div>
      </form>
    </div>
  );
}
