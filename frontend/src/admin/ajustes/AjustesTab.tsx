import { PasswordPanel } from '../../components/admin/PasswordPanel';
import { UpdatePanel } from '../../components/admin/UpdatePanel';
import { isStandaloneAppDisplayMode } from '../comun';
import type { Sesion } from '../useSesion';

export function AjustesTab({ sesion }: { sesion: Sesion }) {
  const { passkeyConfig, passkeyBusy, configureFaceId } = sesion;
  return (
    <>
          <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
            <h2 className="font-bold text-white">Seguridad de la app</h2>
            <p className="mt-1 text-sm text-zinc-400">Configura Face ID (o el método biométrico del dispositivo) al abrir la app instalada.</p>
            {passkeyConfig.registered && passkeyConfig.require_on_app_open ? <p className="mt-3 text-sm text-emerald-300">Face ID se solicitará al abrir la app.</p> : <button disabled={!isStandaloneAppDisplayMode() || passkeyBusy} onClick={configureFaceId} className="mt-3 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">{passkeyBusy?'Configurando…':'Activar Face ID'}</button>}
          </section>
      <PasswordPanel />
      <UpdatePanel />
    </>
  );
}
