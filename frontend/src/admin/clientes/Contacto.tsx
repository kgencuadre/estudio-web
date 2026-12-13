import { MessageCircle, Phone } from 'lucide-react';

const MIN_DIGITOS = 8;
const ENLACE = 'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold sm:flex-none';

/** Llamar y escribir en un toque. */
export function Contacto({ nombre, telefono }: { nombre: string; telefono: string }) {
  const digitos = telefono.replace(/\D/g, '');
  if (digitos.length < MIN_DIGITOS) return null;
  return (
    <>
      <a href={`tel:+${digitos}`} aria-label={`Llamar a ${nombre}`} className={`${ENLACE} bg-zinc-800 text-zinc-100 hover:bg-zinc-700`}>
        <Phone className="h-4 w-4" aria-hidden="true" /> Llamar
      </a>
      <a href={`https://wa.me/${digitos}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp a ${nombre}`} className={`${ENLACE} bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25`}>
        <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp
      </a>
    </>
  );
}
