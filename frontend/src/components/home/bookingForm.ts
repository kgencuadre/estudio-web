import type { StudioData } from './types';

export type BookingStep = 'service' | 'when' | 'data';
export interface BookingForm {
  step: BookingStep; name: string; phone: string; email: string; package_id: string;
  preferred_date: string; preferred_time: string; message: string;
  coupon_code?: string; referral_code?: string;
}
export const EMPTY_BOOKING: BookingForm = {
  step: 'service', name: '', phone: '', email: '', package_id: '', preferred_date: '', preferred_time: '', message: '',
  coupon_code: '', referral_code: '',
};
export interface FreeDay { date: string; times: string[] }

// La fecha llega como AAAA-MM-DD: se lee al mediodía para que la zona horaria no la mueva de día.
export const formatDay = (iso: string, long = false) => new Intl.DateTimeFormat('es', long
  ? { weekday: 'long', day: 'numeric', month: 'long' }
  : { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`));

export const chosenPackage = (form: BookingForm, studio: StudioData) => studio.packages.find((pkg) => String(pkg.id) === form.package_id);

export function summaryText(form: BookingForm, studio: StudioData): string {
  const service = chosenPackage(form, studio)?.name ?? studio.content.booking_package_empty_label;
  const when = form.preferred_date
    ? `${formatDay(form.preferred_date, true)} a las ${form.preferred_time}`
    : 'fecha por coordinar';
  return `${service} · ${when}`;
}

export function whatsappLink(form: BookingForm, studio: StudioData): string {
  const phone = studio.content.contact_phone.replace(/\D/g, '');
  if (!phone) return '';
  const text = `Hola, soy ${form.name.trim()}. Acabo de pedir una reserva: ${summaryText(form, studio)}.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
