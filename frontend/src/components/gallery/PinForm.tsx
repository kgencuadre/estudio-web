import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Button, buttonClass } from '../../ui/Button';
import { TextField } from '../../ui/Field';
import { t } from '../../lib/terms';

export function PinForm({ title, onUnlock }: { title: string; onUnlock: (pin: string) => Promise<void> }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!pin.trim()) return setError('Escribe el PIN.');
    setError('');
    try {
      await onUnlock(pin.trim());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'PIN incorrecto');
    }
  };
  return (
    <main className="flex min-h-screen items-center justify-center bg-ui-bg px-4 font-ui text-ui-text">
      <form onSubmit={submit} noValidate className="flex w-full max-w-sm flex-col gap-4 rounded-ui border border-ui-border bg-ui-surface p-6 shadow-ui">
        <Lock className="mx-auto h-8 w-8 text-ui-brand-text" aria-hidden="true" />
        <div className="text-center">
          <p className="text-sm text-ui-muted">Galería privada</p>
          <h1 className="font-ui-display text-(length:--ui-text-xl)">{title}</h1>
          <p className="mt-1 text-sm text-ui-muted">{t('Escribe el PIN que te compartió {el|la negocio}.')}</p>
        </div>
        <TextField label="PIN de acceso" type="password" inputMode="numeric" autoComplete="one-time-code" value={pin} error={error} onChange={(event) => setPin(event.target.value)} />
        <Button type="submit">Abrir galería</Button>
        <Link to="/cliente" className={buttonClass('quiet')}>Mis galerías</Link>
      </form>
    </main>
  );
}
