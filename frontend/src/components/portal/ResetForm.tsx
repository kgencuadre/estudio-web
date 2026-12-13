import { useState, type FormEvent } from 'react';
import { Button } from '../../ui/Button';
import { TextField } from '../../ui/Field';
import { AccessCard, Problem } from './AccessCard';
import { errorText, resetPassword } from './api';

const MIN_LENGTH = 8;

export function ResetForm({ token, onDone, onBack }: { token: string; onDone: (message: string) => void; onBack: () => void }) {
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < MIN_LENGTH) return setError(`Usa al menos ${MIN_LENGTH} caracteres.`);
    if (password !== repeated) return setError('Las dos contraseñas no son iguales.');
    setBusy(true);
    setError('');
    try {
      onDone((await resetPassword(token, password)).detail);
    } catch (failure) {
      setError(errorText(failure, 'No se pudo guardar la contraseña.'));
      setBusy(false);
    }
  };
  return (
    <AccessCard title="Elige una contraseña" intro={`Debe tener al menos ${MIN_LENGTH} caracteres.`}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField label="Contraseña nueva" type="password" autoComplete="new-password" maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
        <TextField label="Repite la contraseña" type="password" autoComplete="new-password" maxLength={128} value={repeated} onChange={(event) => setRepeated(event.target.value)} />
        <Problem text={error} />
        <Button type="submit" loading={busy}>Guardar contraseña</Button>
      </form>
      <Button variant="quiet" onClick={onBack}>Volver a iniciar sesión</Button>
    </AccessCard>
  );
}
