import type { Gallery } from '../../../types';

const MIN_DIGITOS = 8;

/** Mensaje de WhatsApp con el enlace (y el PIN, si hay); sin teléfono deja elegir el contacto. */
export function enlaceWhatsApp(g: Gallery, telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  const texto = [
    `Aquí están tus fotos de «${g.title}»:`,
    `${window.location.origin}/cliente/galeria/${g.slug}`,
    ...(g.access_pin ? [`PIN: ${g.access_pin}`] : []),
  ].join('\n');
  return `https://wa.me/${digitos.length >= MIN_DIGITOS ? digitos : ''}?text=${encodeURIComponent(texto)}`;
}
