/** `thumb` para la rejilla y `view` para mirar en grande; el original solo se baja. */
export const sizedUrl = (url: string, size: 'thumb' | 'view') => `${url}${url.includes('?') ? '&' : '?'}size=${size}`;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function remainingLabel(expiresAt: string): string | null {
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return null;
  const days = Math.floor(diff / DAY);
  if (days >= 30) return `Disponible por ${plural(Math.floor(days / 30), 'mes', 'meses')}`;
  if (days >= 1) return `Disponible por ${plural(days, 'día', 'días')}`;
  return `Expira en ${Math.max(1, Math.floor(diff / HOUR))} h`;
}
