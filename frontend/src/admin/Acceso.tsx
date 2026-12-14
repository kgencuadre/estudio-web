import { Link } from 'react-router-dom';
import { IconoMarca } from '../components/IconoMarca';
import type { Sesion } from './useSesion';
import { t } from '../lib/terms';
import { esAtencion } from '../api';

/** Pantallas previas al panel: preparación, contraseña y desbloqueo. Devuelve null si ya se puede entrar. */
export function pantallaAcceso(standaloneChat: boolean, sesion: Sesion) {
  const {
    token, password, setPassword, usuario, setUsuario, loginError, passkeyConfig, passkeyConfigLoaded, appPasskeyUnlocked,
    passkeyBusy, loginWithPasskey, handleLogin,
  } = sesion;

  if (standaloneChat && token && !passkeyConfigLoaded) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-5 text-zinc-100" aria-live="polite">
        <p className="text-sm text-zinc-400">Preparando la bandeja…</p>
      </main>
    );
  }

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl"
        >
          <div className="mb-6 text-center">
            <IconoMarca className="mx-auto mb-3 h-8 w-8 text-amber-400" />
            <h1 className="text-xl font-bold text-white">{t('Panel {del|de la negocio}')}</h1>
            <p className="mt-1 text-xs text-zinc-400">El dueño entra solo con la contraseña; el equipo, con su usuario.</p>
          </div>
          <input
            type="text"
            autoComplete="username"
            aria-label="Usuario del equipo"
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            placeholder="Usuario (solo equipo)"
            className="mb-3 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
          <input
            type="password"
            autoComplete="current-password"
            aria-label="Contraseña de administrador"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Contraseña"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
          {loginError && <p className="mt-2 text-xs text-red-400">{loginError}</p>}
          <button
            type="submit"
            className="mt-4 min-h-11 w-full rounded-xl bg-amber-400 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
          >
            Entrar al Panel
          </button>
          {passkeyConfig.registered && <button type="button" onClick={loginWithPasskey} disabled={passkeyBusy} className="mt-3 w-full rounded-xl border border-zinc-700 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60">
            {passkeyBusy ? 'Verificando…' : 'Entrar con Face ID / passkey'}
          </button>}
          <Link to="/" className="mt-4 block text-center text-xs text-zinc-400 hover:text-white">
            ← Volver a la web pública
          </Link>
        </form>
      </div>
    );
  }

  if (standaloneChat && !esAtencion() && passkeyConfigLoaded && passkeyConfig.registered && passkeyConfig.require_on_app_open && !appPasskeyUnlocked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-5 text-zinc-100">
        <section className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900 p-8 text-center shadow-2xl">
          <IconoMarca className="mx-auto mb-4 h-9 w-9 text-amber-400" />
          <h1 className="text-xl font-bold">Desbloquear bandeja</h1>
          <p className="mt-2 text-sm text-zinc-400">Confirma tu identidad con Face ID o la llave de acceso para abrir la app.</p>
          {loginError && <p role="alert" className="mt-4 text-sm text-red-400">{loginError}</p>}
          <button type="button" onClick={loginWithPasskey} disabled={passkeyBusy} className="mt-6 w-full rounded-xl bg-amber-400 px-4 py-3 text-sm font-semibold text-zinc-950 disabled:opacity-60">
            {passkeyBusy ? 'Verificando…' : 'Desbloquear con Face ID'}
          </button>
        </section>
      </main>
    );
  }

  return null;
}
