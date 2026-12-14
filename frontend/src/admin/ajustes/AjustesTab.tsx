import { EquipoPanel } from '../../components/admin/EquipoPanel';
import { PasswordPanel } from '../../components/admin/PasswordPanel';
import { UpdatePanel } from '../../components/admin/UpdatePanel';
import { isStandaloneAppDisplayMode, type Tab } from '../comun';
import { Conexiones } from './Conexiones';
import type { Sesion } from '../useSesion';

export function AjustesTab({ sesion, onNavigate }: { sesion: Sesion; onNavigate: (tab: Tab) => void }) {
  const { passkeyConfig, passkeyBusy, configureFaceId } = sesion;
  return (
    <>
      <Conexiones onNavigate={onNavigate} />
          <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
            <h2 className="font-bold text-white">Huella o Face ID</h2>
            <p className="mt-1 text-sm text-zinc-400">Configura Face ID (o el método biométrico del dispositivo) al abrir la app instalada.</p>
            {passkeyConfig.registered && passkeyConfig.require_on_app_open ? <p className="mt-3 text-sm text-emerald-300">Face ID se solicitará al abrir la app.</p> : <button disabled={!isStandaloneAppDisplayMode() || passkeyBusy} onClick={configureFaceId} className="min-h-11 mt-3 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">{passkeyBusy?'Configurando…':'Activar Face ID'}</button>}
          </section>
      <EquipoPanel />
      <PasswordPanel />
      <UpdatePanel />
    </>
  );
}
