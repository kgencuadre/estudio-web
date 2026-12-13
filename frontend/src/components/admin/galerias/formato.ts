/** El motivo que da el servidor; si no viene, al menos el código. */
export function uploadErrorMessage(xhr: XMLHttpRequest): string {
  try {
    const detail: unknown = JSON.parse(xhr.responseText).detail;
    if (typeof detail === 'string' && detail) return detail;
  } catch {
    // La respuesta no era JSON (por ejemplo, un corte del servidor intermedio).
  }
  return `Error HTTP ${xhr.status}`;
}

export function formatCountdown(expiresAt: string, nowMs: number): { text: string; urgent: boolean; expired: boolean } {
  const diff = new Date(expiresAt).getTime() - nowMs;
  if (diff <= 0) return { text: 'Expirada (eliminando...)', urgent: true, expired: true };

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days >= 365) {
    const years = Math.floor(days / 365);
    const remMonths = Math.floor((days % 365) / 30);
    return {
      text: remMonths > 0 ? `${years}a ${remMonths}m` : `${years} ${years === 1 ? 'año' : 'años'}`,
      urgent: false,
      expired: false,
    };
  }
  if (days >= 30) {
    const months = Math.floor(days / 30);
    const remDays = days % 30;
    return {
      text: remDays > 0 ? `${months}m ${remDays}d` : `${months} ${months === 1 ? 'mes' : 'meses'}`,
      urgent: false,
      expired: false,
    };
  }
  if (days >= 1) {
    return { text: `${days}d ${hours}h ${mins}m`, urgent: days <= 3, expired: false };
  }
  return {
    text: `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`,
    urgent: true,
    expired: false,
  };
}
