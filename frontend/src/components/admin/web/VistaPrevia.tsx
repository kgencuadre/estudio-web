import { useCallback, useEffect, useRef, useState } from 'react';
import { PREVIA_BORRADOR, PREVIA_LISTA } from '../../useVistaPrevia';
import type { SiteContentData } from '../WebsiteContentTab';

const PAGINAS = [
  { ruta: '/', nombre: 'Portada' },
  { ruta: '/about', nombre: 'Sobre nosotros' },
  { ruta: '/blog', nombre: 'Blog' },
];

/** La web real en un marco del ancho de un teléfono, con los cambios aún sin guardar. */
export function VistaPrevia({ borrador }: { borrador: SiteContentData }) {
  const marco = useRef<HTMLIFrameElement>(null);
  const [ruta, setRuta] = useState('/');

  const enviar = useCallback(() => {
    marco.current?.contentWindow?.postMessage({ type: PREVIA_BORRADOR, content: borrador }, window.location.origin);
  }, [borrador]);

  useEffect(enviar, [enviar]);
  useEffect(() => {
    const recibir = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === PREVIA_LISTA) enviar();
    };
    window.addEventListener('message', recibir);
    return () => window.removeEventListener('message', recibir);
  }, [enviar]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Página de la vista previa">
        {PAGINAS.map((pagina) => (
          <button key={pagina.ruta} type="button" aria-pressed={ruta === pagina.ruta} onClick={() => setRuta(pagina.ruta)}
            className={`min-h-11 min-w-11 rounded-xl px-3 text-sm ${ruta === pagina.ruta ? 'bg-amber-400 font-semibold text-zinc-950' : 'bg-zinc-800 text-zinc-200'}`}>
            {pagina.nombre}
          </button>
        ))}
      </div>
      <iframe key={ruta} ref={marco} src={`${ruta}?vista=previa`} title="Vista previa de tu web"
        className="mx-auto h-[70svh] w-full max-w-[26rem] rounded-2xl border border-zinc-700 bg-zinc-950" />
    </div>
  );
}
