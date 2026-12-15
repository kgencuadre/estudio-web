import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { apiFetch } from '../../api';
import { Button } from '../../ui/Button';
import { TextArea, TextField } from '../../ui/Field';
import { chosenPackage, type BookingForm } from './bookingForm';
import type { StudioData } from './types';

interface Props {
  studio: StudioData; form: BookingForm; sending: boolean; error: string;
  onChange: (form: BookingForm) => void; onSubmit: () => void; onPickAgain: () => void;
}

export function BookingData({ studio, form, sending, error, onChange, onSubmit, onPickAgain }: Props) {
  const { content } = studio;
  const [couponMsg, setCouponMsg] = useState('');
  const [couponError, setCouponError] = useState('');
  const field = (key: 'name' | 'phone' | 'email' | 'message') => ({
    name: key,
    value: form[key],
    onChange: (event: { target: { value: string } }) => onChange({ ...form, [key]: event.target.value }),
  });
  const applyCoupon = async () => {
    setCouponMsg('');
    setCouponError('');
    const code = (form.coupon_code || '').trim();
    if (!code) return;
    const pkg = chosenPackage(form, studio);
    try {
      const res = await apiFetch<{ discount_amount: number; code: string }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code, amount: pkg?.price ?? 0 }),
      });
      setCouponMsg(`Cupón ${res.code} aplicado (-${studio.currency}${Math.round(res.discount_amount).toLocaleString('es-CL')})`);
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Cupón no válido');
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.name.trim()) onSubmit();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-xs text-ui-muted">{content.booking_required_note}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="book-name" label={`${content.booking_name_label} *`} required autoComplete="name" placeholder={content.booking_name_placeholder} {...field('name')} />
        <TextField id="book-phone" label={`${content.booking_phone_label} *`} required type="tel" autoComplete="tel" placeholder={content.booking_phone_placeholder} {...field('phone')} />
      </div>
      <TextField id="book-email" label={content.booking_email_label} type="email" autoComplete="email" placeholder={content.booking_email_placeholder} {...field('email')} />
      <TextArea id="book-message" label={content.booking_message_label} rows={3} placeholder={content.booking_message_placeholder} {...field('message')} />
      <div className="space-y-2">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[160px]">
            <TextField
              id="book-coupon"
              label="Código de cupón (opcional)"
              placeholder="Ej. PROMO15"
              value={form.coupon_code || ''}
              onChange={(e) => onChange({ ...form, coupon_code: e.target.value.toUpperCase() })}
            />
          </div>
          <Button variant="secondary" onClick={applyCoupon}>Aplicar</Button>
        </div>
        {couponMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{couponMsg}</p>}
        {couponError && <p role="alert" className="text-xs text-ui-danger">{couponError}</p>}
      </div>
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-ui-danger">
          {error}
          {form.preferred_date && <Button variant="secondary" onClick={onPickAgain}>Elegir otra hora</Button>}
        </div>
      )}
      <Button type="submit" loading={sending} className="w-full">
        <Send aria-hidden="true" className="h-4 w-4" />
        {sending ? content.booking_sending_label : content.booking_submit_label}
      </Button>
    </form>
  );
}
