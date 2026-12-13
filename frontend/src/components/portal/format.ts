export const money = (currency: string, amount: number) => `${currency}${Math.round(amount).toLocaleString('es-CL')}`;

/** «2030-05-02» → «jueves, 2 de mayo de 2030», sin corrimientos de zona horaria. */
export function longDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function todayIso(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
