import { EquipoPanel } from '../../components/admin/EquipoPanel';
import { PasswordPanel } from '../../components/admin/PasswordPanel';
import { UpdatePanel } from '../../components/admin/UpdatePanel';
import { RespaldoPanel } from './RespaldoPanel';
import { isStandaloneAppDisplayMode, type Tab } from '../comun';
import { Conexiones } from './Conexiones';
import { ContratosPanel } from './ContratosPanel';
import { CuestionariosPanel } from './CuestionariosPanel';
import { CuponesPanel } from './CuponesPanel';
import { FunnelPanel } from './FunnelPanel';
import { MobileDevices } from './MobileDevices';
import type { Sesion } from '../useSesion';
import { t } from '../../lib/terms';

export function AjustesTab({ sesion, onNavigate }: { sesion: Sesion; onNavigate: (tab: Tab) => void }) {
  const { passkeyConfig, passkeyBusy, configureFaceId } = sesion;
  return (
    <>
      <Conexiones onNavigate={onNavigate} />
      <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
        <h2 className="font-bold text-white">Asistente de inicio</h2>
        <p className="mt-1 text-sm text-zinc-400">{t('Rubro, datos {del|de la negocio}, horario y contraseña. Se puede repetir sin borrar nada.')}</p>
        <a href="/admin?asistente=1" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-zinc-700 px-4 text-sm font-semibold text-white hover:bg-zinc-800">Abrir el asistente</a>
      </section>
          <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
            <h2 className="font-bold text-white">Huella o Face ID</h2>
            <p className="mt-1 text-sm text-zinc-400">Configura Face ID (o el método biométrico del dispositivo) al abrir la app instalada.</p>
            {passkeyConfig.registered && passkeyConfig.require_on_app_open ? <p className="mt-3 text-sm text-emerald-300">Face ID se solicitará al abrir la app.</p> : <button disabled={!isStandaloneAppDisplayMode() || passkeyBusy} onClick={configureFaceId} className="min-h-11 mt-3 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">{passkeyBusy?'Configurando…':'Activar Face ID'}</button>}
          </section>
      <EquipoPanel />
      <MobileDevices />
      <ContratosPanel />
      <CuestionariosPanel />
      <CuponesPanel />
      <FunnelPanel />
      <PasswordPanel />
      <RespaldoPanel />
      <UpdatePanel />
    </>
  );
}
