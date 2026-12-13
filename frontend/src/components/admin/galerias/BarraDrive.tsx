import { useState } from 'react';
import { Cloud, ExternalLink, Settings2 } from 'lucide-react';
import type { GalleriesTabProps } from './tipos';

type Props = Pick<GalleriesTabProps, 'driveCfg' | 'setDriveCfg' | 'driveSecret' | 'setDriveSecret' | 'driveSaved' | 'onSaveDriveConfig' | 'onConnectDrive' | 'onDisconnectDrive'>;

export function BarraDrive({ driveCfg, setDriveCfg, driveSecret, setDriveSecret, driveSaved, onSaveDriveConfig, onConnectDrive, onDisconnectDrive }: Props) {
  const [driveOpen, setDriveOpen] = useState(!driveCfg.connected);

  return (
    <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-xl ${
              driveCfg.connected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            <Cloud className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-white">
              {driveCfg.connected
                ? `Google Drive conectado (${driveCfg.connected_email || 'activo'})`
                : 'Almacenamiento local (Google Drive sin conectar)'}
            </p>
            <p className="text-xs text-zinc-400">
              {driveCfg.connected && driveCfg.enabled
                ? 'Las fotos nuevas se suben a Drive y se muestran por proxy privado en tu web.'
                : 'Las fotos se guardan en disco local del servidor.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {driveSaved && <span className="text-xs font-semibold text-emerald-400">✓ Guardado</span>}
          <button
            type="button"
            onClick={() => setDriveOpen((o) => !o)}
            className="min-h-11 min-w-11 inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Settings2 className="h-3.5 w-3.5" />
            {driveOpen ? 'Ocultar Drive' : 'Configurar Drive'}
          </button>
        </div>
      </div>

      {driveOpen && (
        <form onSubmit={onSaveDriveConfig} className="space-y-3 border-t border-zinc-800/80 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={driveCfg.client_id}
              onChange={(e) => setDriveCfg({ ...driveCfg, client_id: e.target.value })}
              placeholder="Google OAuth Client ID"
              className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
            />
            <input
              type="password"
              autoComplete="off"
              value={driveSecret}
              onChange={(e) => setDriveSecret(e.target.value)}
              placeholder={driveCfg.has_client_secret ? 'Client Secret guardado (dejar vacío para mantener)' : 'Google OAuth Client Secret'}
              className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
            />
            <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={driveCfg.enabled}
                onChange={(e) => setDriveCfg({ ...driveCfg, enabled: e.target.checked })}
              />
              Subir nuevas fotos a Google Drive
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
            <span className="min-w-0">
              URI autorizada: <code className="break-all text-amber-300">{window.location.origin}/api/admin/drive/callback</code>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="min-h-11 min-w-11 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700"
              >
                Guardar Credenciales
              </button>
              {!driveCfg.connected ? (
                <button
                  type="button"
                  onClick={onConnectDrive}
                  className="min-h-11 min-w-11 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
                >
                  Conectar con Google Drive
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onDisconnectDrive}
                  className="min-h-11 min-w-11 rounded-xl border border-red-500/40 px-3.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/10"
                >
                  Desconectar Drive
                </button>
              )}
            </div>
          </div>
          {driveCfg.last_error && <p className="text-xs text-red-400">Error Drive: {driveCfg.last_error}</p>}
        </form>
      )}
    </div>
  );
}
