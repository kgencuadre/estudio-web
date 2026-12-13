import { useState, type FormEvent } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { apiFetch } from '../../api';
import { Button } from '../../ui/Button';
import { SelectField, TextArea, TextField } from '../../ui/Field';
import { Section } from './Section';
import { formatPrice, type StudioData } from './types';

export interface BookingForm { name: string; phone: string; email: string; package_id: string; preferred_date: string; message: string }
export const EMPTY_BOOKING: BookingForm = { name: '', phone: '', email: '', package_id: '', preferred_date: '', message: '' };

async function sendBooking(form: BookingForm, studio: StudioData) {
  const chosen = studio.packages.find((pkg) => String(pkg.id) === form.package_id);
  await apiFetch('/api/bookings', {
    method: 'POST',
    body: JSON.stringify({ ...form, package_id: chosen?.id ?? null, package_name: chosen?.name ?? '' }),
  });
}

export function Booking({ studio, form, onChange }: { studio: StudioData; form: BookingForm; onChange: (form: BookingForm) => void }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const { content } = studio;
  const field = (key: keyof BookingForm) => ({
    name: key,
    value: form[key],
    onChange: (event: { target: { value: string } }) => onChange({ ...form, [key]: event.target.value }),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    setState('sending');
    setError('');
    try {
      await sendBooking(form, studio);
      setState('sent');
      onChange(EMPTY_BOOKING);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error al enviar la solicitud');
      setState('idle');
    }
  };

  return (
    <Section id="reservar" title={content.booking_title} intro={content.booking_description} narrow>
      <div className="rounded-ui border border-ui-border bg-ui-surface p-5 sm:p-8">
        {state === 'sent' ? (
          <div role="status" className="flex items-center gap-3 text-ui-success">
            <CheckCircle2 aria-hidden="true" className="h-6 w-6 shrink-0" />
            <div><p className="font-semibold">{content.booking_success_title}</p><p className="text-sm">{content.booking_success_description}</p></div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-xs text-ui-muted">{content.booking_required_note}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="book-name" label={`${content.booking_name_label} *`} required autoComplete="name" placeholder={content.booking_name_placeholder} {...field('name')} />
              <TextField id="book-phone" label={`${content.booking_phone_label} *`} required type="tel" autoComplete="tel" placeholder={content.booking_phone_placeholder} {...field('phone')} />
              <TextField id="book-email" label={content.booking_email_label} type="email" autoComplete="email" placeholder={content.booking_email_placeholder} {...field('email')} />
              <TextField id="book-date" label={content.booking_date_label} type="date" {...field('preferred_date')} />
            </div>
            {studio.packages.length > 0 && (
              <SelectField id="book-package" label={content.booking_package_label} {...field('package_id')}>
                <option value="">{content.booking_package_empty_label}</option>
                {studio.packages.map((pkg) => <option key={pkg.id} value={pkg.id}>{pkg.name} ({formatPrice(studio.currency, pkg.price)})</option>)}
              </SelectField>
            )}
            <TextArea id="book-message" label={content.booking_message_label} rows={3} placeholder={content.booking_message_placeholder} {...field('message')} />
            {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
            <Button type="submit" loading={state === 'sending'} className="w-full">
              <Send aria-hidden="true" className="h-4 w-4" />
              {state === 'sending' ? content.booking_sending_label : content.booking_submit_label}
            </Button>
          </form>
        )}
      </div>
    </Section>
  );
}
