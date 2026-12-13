import { getAdminToken } from '../../api';

/** Descarga el comprobante; en el celular ofrece compartirlo. */
export async function entregarComprobante(paymentId: number): Promise<void> {
  const response = await fetch(`/api/admin/payments/${paymentId}/receipt`, { headers: { Authorization: `Bearer ${getAdminToken()}` } });
  if (!response.ok) throw new Error('No se pudo generar el comprobante');
  const file = new File([await response.blob()], `comprobante-${paymentId}.pdf`, { type: 'application/pdf' });
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    // Cerrar la hoja de compartir sin elegir destino no es un error.
    await navigator.share({ files: [file] }).catch((e: unknown) => {
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e;
    });
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(link.href);
}
