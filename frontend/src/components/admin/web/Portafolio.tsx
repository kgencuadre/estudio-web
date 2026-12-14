import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { apiFetch } from '../../../api';
import type { Gallery, Photo } from '../../../types';

const cargar = () => apiFetch<Gallery>('/api/admin/portfolio/ensure', { method: 'POST' }, true);
const BOTON = 'flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-800 px-4 text-sm font-medium text-zinc-200 hover:bg-zinc-800';

/** Fotos de la web para negocios sin galerías privadas. */
export function Portafolio({ onFotos }: { onFotos: (fotos: Photo[]) => void }) {
  const [fotos, setFotos] = useState<Photo[]>([]);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const hacer = async (accion: () => Promise<unknown>) => {
    setOcupado(true);
    setError('');
    try {
      await accion();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar. Intenta de nuevo.');
    }
    try {
      const nuevas = (await cargar()).photos;
      setFotos(nuevas);
      onFotos(nuevas);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las fotos.');
    }
    setOcupado(false);
  };

  useEffect(() => { void hacer(async () => {}); }, []);

  const subir = (lista: FileList | null) => hacer(async () => {
    // De una en una: si la red se corta, las ya subidas quedan.
    for (const archivo of Array.from(lista ?? [])) {
      const form = new FormData();
      form.append('files', archivo);
      await apiFetch('/api/admin/portfolio/photos', { method: 'POST', body: form }, true);
    }
  });

  const quitar = (foto: Photo) => {
    if (!confirm(`¿Quitar la foto «${foto.original_name}» de la web?`)) return;
    void hacer(() => apiFetch(`/api/admin/photos/${foto.id}`, { method: 'DELETE' }, true));
  };

  return (
    <details className="cms-accordion" open>
      <summary className="cms-accordion-summary">Fotos de tus trabajos</summary>
      <div className="space-y-3 border-t border-zinc-800 pt-5">
        <input ref={entrada} type="file" accept="image/*" multiple className="sr-only" aria-label="Fotos para la web"
          onChange={(e) => { void subir(e.target.files).then(() => { if (entrada.current) entrada.current.value = ''; }); }} />
        <button type="button" className={BOTON} disabled={ocupado} onClick={() => entrada.current?.click()}>
          <ImagePlus className="h-4 w-4" aria-hidden="true" /> {ocupado ? 'Un momento…' : 'Subir fotos'}
        </button>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {fotos.map((foto) => (
            <li key={foto.id} className="space-y-2">
              <img src={`${foto.url}?size=thumb`} alt={foto.original_name} className="aspect-square w-full rounded-xl object-cover" />
              <button type="button" className={`${BOTON} w-full`} disabled={ocupado} onClick={() => quitar(foto)} aria-label={`Quitar ${foto.original_name}`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Quitar
              </button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
