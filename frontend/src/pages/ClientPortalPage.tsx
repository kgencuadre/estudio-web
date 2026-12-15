import { t } from '../lib/terms';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { SiteHeader } from '../components/SiteHeader';
import { navLabels } from '../components/siteNav';
import { usePublicStudio } from '../components/usePublicStudio';
import { Appointments } from '../components/portal/Appointments';
import { Contracts } from '../components/portal/Contracts';
import { Galleries } from '../components/portal/Galleries';
import { LoginForm } from '../components/portal/LoginForm';
import { Payments } from '../components/portal/Payments';
import { Questionnaires } from '../components/portal/Questionnaires';
import { Quotes } from '../components/portal/Quotes';
import { RecoverForm } from '../components/portal/RecoverForm';
import { ResetForm } from '../components/portal/ResetForm';
import { WorkStatus } from '../components/portal/WorkStatus';
import { useOverview } from '../components/portal/useOverview';
import { Button, buttonClass } from '../ui/Button';
import { pageTitle } from '../components/pageTitle';

const RESET_HASH = '#restablecer=';

type Session = ReturnType<typeof useOverview>;

/** Lo que se ve sin sesión: entrar, pedir el enlace o estrenar contraseña. */
function Access({ session }: { session: Session }) {
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const [forgot, setForgot] = useState(false);
  const [notice, setNotice] = useState('');
  const resetToken = hash.startsWith(RESET_HASH) ? hash.slice(RESET_HASH.length) : '';
  const leaveReset = (message = '') => {
    setNotice(message);
    setForgot(false);
    navigate(pathname, { replace: true });
  };
  if (resetToken) return <ResetForm token={resetToken} onBack={() => leaveReset()} onDone={(message) => { session.signOut(); leaveReset(message); }} />;
  if (forgot) return <RecoverForm onBack={() => setForgot(false)} />;
  return <LoginForm notice={notice} problem={session.error} onSignIn={session.signIn} onForgot={() => setForgot(true)} />;
}

function MyArea({ session }: { session: Session }) {
  const { data, error } = session;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 font-ui-display leading-tight break-words text-(length:--ui-text-2xl)">{data ? `Hola, ${data.name}` : 'Tu área'}</h1>
        <Button variant="secondary" onClick={() => session.signOut()}><LogOut className="h-4 w-4" aria-hidden="true" /> Salir</Button>
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-ui-danger">{error}</p>
          <Button variant="secondary" onClick={session.retry}>Reintentar</Button>
        </div>
      )}
      {!data && !error && <p role="status" className="text-sm text-ui-muted">Cargando tus datos…</p>}
      {data && (
        <>
          <WorkStatus items={data.work_status ?? []} />
          <Appointments appointments={data.appointments} />
          <Contracts contracts={data.contracts ?? []} currency={data.currency} />
          <Questionnaires items={data.questionnaires ?? []} />
          <Quotes quotes={data.quotes ?? []} currency={data.currency} />
          <Payments payment={data.payment} currency={data.currency} receipts={data.receipts ?? []} token={session.token} />
          <Galleries galleries={data.galleries} />
        </>
      )}
    </div>
  );
}

export function ClientPortalPage() {
  const studio = usePublicStudio();
  const session = useOverview();
  const { hash } = useLocation();
  const name = studio?.studio_name ?? '';

  useEffect(() => { if (name) document.title = pageTitle(t('Área de {clientes}'), name); }, [name]);

  const signedIn = session.token && !hash.startsWith(RESET_HASH);
  return (
    <div className="min-h-screen bg-ui-bg font-ui text-ui-text">
      <SiteHeader studioName={name} activePage="client" labels={navLabels(studio?.content)} />
      <main className="mx-auto min-h-[70svh] max-w-5xl px-4 py-8 sm:px-6">
        {signedIn ? <MyArea session={session} /> : <Access session={session} />}
        <p className="mt-8 flex justify-center"><Link to="/" className={buttonClass('quiet')}>Volver a {name || 'la portada'}</Link></p>
      </main>
    </div>
  );
}
