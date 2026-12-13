import { useState, type FormEvent } from 'react';
import { Button } from '../../ui/Button';
import { TextField } from '../../ui/Field';
import { AccessCard, Problem } from './AccessCard';
import { askRecovery, errorText } from './api';

export function RecoverForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setSent((await askRecovery(email)).detail);
    } catch (failure) {
      setError(errorText(failure, 'No se pudo pedir el enlace.'));
    }
    setBusy(false);
  };
  return (
    <AccessCard title="Recuperar contraseña" intro="Escribe tu correo y te enviamos un enlace para elegir una nueva.">
      {sent ? <p role="status" className="text-sm text-ui-success">{sent}</p> : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <TextField label="Correo" type="email" name="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          <Problem text={error} />
          <Button type="submit" loading={busy}>Enviarme el enlace</Button>
        </form>
      )}
      <Button variant="quiet" onClick={onBack}>Volver a iniciar sesión</Button>
    </AccessCard>
  );
}
