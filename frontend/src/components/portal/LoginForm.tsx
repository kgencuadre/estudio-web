import { useState, type FormEvent } from 'react';
import { Button } from '../../ui/Button';
import { TextField } from '../../ui/Field';
import { AccessCard, Problem } from './AccessCard';
import { errorText, login } from './api';
import { t } from '../../lib/terms';

type Props = { notice: string; problem: string; onSignIn: (token: string) => void; onForgot: () => void };

export function LoginForm({ notice, problem, onSignIn, onForgot }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onSignIn((await login(email, password)).token);
    } catch (failure) {
      setError(errorText(failure, 'No se pudo iniciar sesión.'));
      setBusy(false);
    }
  };
  return (
    <AccessCard title={t('Área de {clientes}')} intro={t('Entra con el correo y la contraseña que te entregó {el|la negocio} para ver tus citas, pagos y galerías.')}>
      {notice && <p role="status" className="text-sm text-ui-success">{notice}</p>}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField label="Correo" type="email" name="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <TextField label="Contraseña" type="password" name="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        <Problem text={error || problem} />
        <Button type="submit" loading={busy}>Iniciar sesión</Button>
      </form>
      <Button variant="quiet" onClick={onForgot}>¿Olvidaste tu contraseña?</Button>
    </AccessCard>
  );
}
