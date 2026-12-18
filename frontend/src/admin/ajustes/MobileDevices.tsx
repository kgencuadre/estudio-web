import { useEffect, useState } from 'react';
import { QrCode, Smartphone, Trash2 } from 'lucide-react';
import { apiFetch } from '../../api';

interface Movil { id: number; name: string; person: string; created_at: string; last_seen_at: string | null; push_registered: boolean }
interface Codigo { code: string; expires_at: string; qr: string; qr_svg: string }

const texto = (error: unknown) => (error instanceof Error ? error.message : 'No se pudo completar. Inténtalo de nuevo.');
const reloj = (segundos: number) => `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
const visto = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' }) : 'Aún sin conectarse');

function useCuentaAtras(expiraEn: string | undefined): number {
  const [restan, setRestan] = useState(0);
  useEffect(() => {
    if (!expiraEn) return;
    const calcular = () => Math.max(0, Math.round((new Date(expiraEn).getTime() - Date.now()) / 1000));
    setRestan(calcular());
    const timer = setInterval(() => setRestan(calcular()), 1000);
    return () => clearInterval(timer);
  }, [expiraEn]);
  return restan;
}

export function MobileDevices() {
  const [moviles, setMoviles] = useState<Movil[]>([]);
  const [codigo, setCodigo] = useState<Codigo | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const restan = useCuentaAtras(codigo?.expires_at);

  const load = () => apiFetch<Movil[]>('/api/admin/app/devices', {}, true).then(setMoviles).catch((error) => setMessage(texto(error)));
  useEffect(() => { void load(); }, []);

  const conectar = async () => {
    setBusy(true);
    setMessage('');
    try {
      setCodigo(await apiFetch<Codigo>('/api/admin/app/pair', { method: 'POST' }, true));
    } catch (error) {
      setMessage(texto(error));
    } finally {
      setBusy(false);
    }
  };

  const revocar = async (movil: Movil) => {
    if (!confirm(`¿Revocar «${movil.name}»? Ese móvil dejará de recibir mensajes y tendrá que volver a conectarse.`)) return;
    try {
      await apiFetch(`/api/admin/app/devices/${movil.id}`, { method: 'DELETE' }, true);
      setMessage(`«${movil.name}» ya no tiene acceso.`);
      await load();
    } catch (error) {
      setMessage(texto(error));
    }
  };

  return (
    <section className="mb-5 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-6">
      <h2 className="font-bold text-white">Móviles</h2>
      <p className="mt-1 text-sm text-zinc-400">Teléfonos con la app Mensajero conectados a tu bandeja. Puedes quitarles el acceso cuando quieras.</p>
      {moviles.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">Todavía no hay ningún móvil conectado.</p>
      ) : (
        <ul className="mt-3 divide-y divide-zinc-800 rounded-xl border border-zinc-800">
          {moviles.map((movil) => (
            <li key={movil.id} className="flex items-center justify-between gap-3 py-1 pl-3 pr-1">
              <span className="flex min-w-0 items-center gap-2">
                <Smartphone className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate text-sm text-zinc-100">{movil.name} <span className="text-zinc-500">· {movil.person}</span></span>
                  <span className="block truncate text-xs text-zinc-500">{visto(movil.last_seen_at)}</span>
                </span>
              </span>
              <button type="button" onClick={() => void revocar(movil)} aria-label={`Revocar ${movil.name}`} title="Revocar acceso" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-500/10 hover:text-red-300">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {codigo && (
        <div className="mt-3 flex flex-col items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3 sm:flex-row sm:items-center">
          <div className="rounded-lg bg-white p-2">
            <img src={`data:image/svg+xml;utf8,${encodeURIComponent(codigo.qr_svg)}`} alt="Código QR para conectar el móvil" className="h-44 w-44" />
          </div>
          <div className="text-sm text-zinc-300">
            <p>Abre Mensajero y escanea el QR, o escribe este código:</p>
            <p className="mt-1 font-mono text-3xl tracking-widest text-white">{codigo.code}</p>
            <p role="timer" className={`mt-1 ${restan === 0 ? 'text-red-300' : 'text-amber-300'}`}>{restan === 0 ? 'El código venció. Crea otro.' : `Vence en ${reloj(restan)}`}</p>
          </div>
        </div>
      )}
      <p role="status" className="mt-3 text-sm text-amber-300 empty:hidden">{message}</p>
      <button type="button" disabled={busy} onClick={() => void conectar()} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">
        <QrCode className="h-4 w-4" aria-hidden="true" /> Conectar un móvil
      </button>
    </section>
  );
}
