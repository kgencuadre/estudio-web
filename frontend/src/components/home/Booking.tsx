import { on } from '../../lib/modules';
import { useEffect, useRef, useState, type Ref } from 'react';
import { ArrowLeft, CheckCircle2, MessageSquare } from 'lucide-react';
import { apiFetch } from '../../api';
import { Button, buttonClass } from '../../ui/Button';
import { SelectField } from '../../ui/Field';
import { BookingData } from './BookingData';
import { BookingWhen } from './BookingWhen';
import { chosenPackage, EMPTY_BOOKING, summaryText, whatsappLink, type BookingForm, type BookingStep } from './bookingForm';
import { Section } from './Section';
import { formatPrice, type StudioData } from './types';

export { EMPTY_BOOKING };

const TITLES: Record<BookingStep, string> = { service: 'Elige el servicio', when: 'Elige día y hora', data: 'Tus datos' };

async function sendBooking(form: BookingForm, studio: StudioData) {
  const chosen = chosenPackage(form, studio);
  const { step: _step, ...fields } = form;
  const refFromUrl = new URLSearchParams(window.location.search).get('ref') || '';
  await apiFetch('/api/bookings', {
    method: 'POST',
    body: JSON.stringify({
      ...fields,
      referral_code: fields.referral_code || refFromUrl,
      package_id: chosen?.id ?? null,
      package_name: chosen?.name ?? '',
    }),
  });
}

function ServiceStep({ studio, initial, onPick }: { studio: StudioData; initial: string; onPick: (packageId: string) => void }) {
  const [packageId, setPackageId] = useState(initial);
  const { content } = studio;
  return (
    <div className="space-y-4">
      <SelectField id="reserva-paquete" label={content.booking_package_label} value={packageId} onChange={(event) => setPackageId(event.target.value)}>
        <option value="">{content.booking_package_empty_label}</option>
        {studio.packages.map((pkg) => <option key={pkg.id} value={String(pkg.id)}>{pkg.name} · {formatPrice(studio.currency, pkg.price)}</option>)}
      </SelectField>
      <Button className="w-full" onClick={() => onPick(packageId)}>Continuar</Button>
    </div>
  );
}

function Done({ studio, sent, onAgain, focusRef }: { studio: StudioData; sent: BookingForm; onAgain: () => void; focusRef: Ref<HTMLDivElement> }) {
  const link = whatsappLink(sent, studio);
  return (
    <div className="space-y-4">
      <div ref={focusRef} tabIndex={-1} role="status" className="flex items-start gap-3">
        <CheckCircle2 aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-ui-success" />
        <div>
          <p className="font-semibold text-ui-success">{studio.content.booking_success_title}</p>
          <p className="text-sm">{studio.content.booking_success_description}</p>
          <p className="mt-2 text-sm text-ui-muted">{summaryText(sent, studio)}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        {link && <a href={link} target="_blank" rel="noreferrer" className={buttonClass('primary')}><MessageSquare aria-hidden="true" className="h-4 w-4" />Escribir por WhatsApp</a>}
        <Button variant="secondary" onClick={onAgain}>Hacer otra reserva</Button>
      </div>
    </div>
  );
}

export function Booking({ studio, form, onChange }: { studio: StudioData; form: BookingForm; onChange: (form: BookingForm) => void }) {
  const [sent, setSent] = useState<BookingForm | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const { content } = studio;
  const hasServices = studio.packages.length > 0;
  // Sin agenda no se elige fecha.
  const steps = (['service', 'when', 'data'] as BookingStep[]).filter((name) => (name !== 'service' || hasServices) && (name !== 'when' || on('agenda')));
  const step = steps.includes(form.step) ? form.step : steps.find((name) => name === 'data' || form.step === 'service') ?? 'data';
  const position = steps.indexOf(step);

  // El botón que se pulsa desaparece: el foco pasa al título nuevo o a la confirmación.
  const target = useRef<HTMLHeadingElement & HTMLDivElement>(null);
  const moveFocus = useRef(false);
  useEffect(() => {
    if (!moveFocus.current || !target.current) return;
    moveFocus.current = false;
    target.current.focus();
  });
  const go = (changes: Partial<BookingForm>) => { moveFocus.current = true; setError(''); onChange({ ...form, ...changes }); };

  const submit = async () => {
    setSending(true);
    setError('');
    try {
      await sendBooking(form, studio);
      moveFocus.current = true;
      setSent(form);
      onChange(EMPTY_BOOKING);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error al enviar la solicitud');
    } finally {
      setSending(false);
    }
  };

  return (
    <Section id="reservar" title={content.booking_title} intro={content.booking_description} narrow>
      <div data-no-floating className="rounded-ui border border-ui-border bg-ui-surface p-5 sm:p-8">
        {sent && form === EMPTY_BOOKING ? <Done studio={studio} sent={sent} focusRef={target} onAgain={() => { moveFocus.current = true; setSent(null); }} /> : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 ref={target} tabIndex={-1} className="font-semibold"><span className="block text-xs font-normal text-ui-muted">Paso {position + 1} de {steps.length}</span>{TITLES[step]}</h3>
              {position > 0 && <Button variant="quiet" onClick={() => go({ step: steps[position - 1] })}><ArrowLeft aria-hidden="true" className="h-4 w-4" />Atrás</Button>}
            </div>
            {step !== 'service' && (
              <p data-resumen className="rounded-ui border border-ui-border px-3 py-2 text-sm text-ui-muted">
                {step === 'data' ? summaryText(form, studio) : chosenPackage(form, studio)?.name ?? content.booking_package_empty_label}
              </p>
            )}
            {step === 'service' && <ServiceStep studio={studio} initial={form.package_id} onPick={(package_id) => go({ package_id, step: on('agenda') ? 'when' : 'data' })} />}
            {step === 'when' && <BookingWhen label={content.booking_date_label} initialDate={form.preferred_date} onPick={(preferred_date, preferred_time) => go({ preferred_date, preferred_time, step: 'data' })} />}
            {step === 'data' && <BookingData studio={studio} form={form} sending={sending} error={error} onChange={onChange} onSubmit={submit} onPickAgain={() => go({ step: 'when' })} />}
          </div>
        )}
      </div>
    </Section>
  );
}
