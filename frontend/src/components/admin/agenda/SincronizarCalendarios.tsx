import { useEffect, useState } from 'react';
import { Link, RefreshCw, Trash, Upload } from 'lucide-react';
import { apiFetch } from '../../../api';
import type { CalendarFeed } from './comun';

export function SincronizarCalendarios({ onImportComplete }: { onImportComplete: () => Promise<void> }) {
  const [icsUrl, setIcsUrl] = useState('');
  const [icsBusy, setIcsBusy] = useState(false);
  const [externalIcsUrl, setExternalIcsUrl] = useState('');
  const [externalIcsTitle, setExternalIcsTitle] = useState('');
  const [calendarFeeds, setCalendarFeeds] = useState<CalendarFeed[]>([]);

  const refreshFeeds = async () => {
    try { setCalendarFeeds(await apiFetch<CalendarFeed[]>('/api/admin/calendar/feeds', {}, true)); } catch { /* se vuelve a cargar al sincronizar */ }
  };

  useEffect(() => {
    void refreshFeeds();
    const timer = window.setInterval(() => { void onImportComplete(); void refreshFeeds(); }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleIcsLink = async () => {
    setIcsBusy(true);
    try {
      const result = await apiFetch<{ url: string }>('/api/admin/calendar/ics-link', {}, true);
      setIcsUrl(result.url);
      await navigator.clipboard.writeText(result.url);
      window.alert('Enlace ICS copiado. Puedes suscribirlo en tu calendario; se actualizará al refrescarlo.');
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo generar el enlace ICS.'); }
    finally { setIcsBusy(false); }
  };

  const importIcs = async (file?: File) => {
    if (!file) return;
    setIcsBusy(true);
    try {
      const form = new FormData(); form.append('file', file);
      const result = await apiFetch<{ imported: number }>('/api/admin/calendar/import', { method: 'POST', body: form }, true);
      await onImportComplete();
      window.alert(`Se importaron o actualizaron ${result.imported} eventos como bloqueos personales.`);
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo importar el archivo ICS.'); }
    finally { setIcsBusy(false); }
  };

  const subscribeIcs = async () => {
    if (!externalIcsUrl.trim()) return;
    setIcsBusy(true);
    try {
      const result = await apiFetch<CalendarFeed & { imported: number }>('/api/admin/calendar/feeds', {
        method: 'POST', body: JSON.stringify({ url: externalIcsUrl.trim(), title: externalIcsTitle.trim() || 'Calendario suscrito' }),
      }, true);
      setExternalIcsUrl(''); setExternalIcsTitle('');
      await refreshFeeds(); await onImportComplete();
      window.alert(`Calendario suscrito y sincronizado: ${result.imported} eventos.`);
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo suscribir el calendario ICS.'); }
    finally { setIcsBusy(false); }
  };

  const syncFeed = async (feed: CalendarFeed) => {
    setIcsBusy(true);
    try {
      await apiFetch(`/api/admin/calendar/feeds/${feed.id}/sync`, { method: 'POST' }, true);
      await refreshFeeds(); await onImportComplete();
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo sincronizar el calendario.'); await refreshFeeds(); }
    finally { setIcsBusy(false); }
  };

  const deleteFeed = async (feed: CalendarFeed) => {
    if (!confirm(`¿Quitar “${feed.title}” y sus eventos de la agenda?`)) return;
    setIcsBusy(true);
    try {
      await apiFetch(`/api/admin/calendar/feeds/${feed.id}`, { method: 'DELETE' }, true);
      await refreshFeeds(); await onImportComplete();
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo quitar el calendario.'); }
    finally { setIcsBusy(false); }
  };

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
      <div>
        <h3 className="text-sm font-semibold text-white">Sincronización de calendarios</h3>
        <p className="mt-1 text-xs text-zinc-400">Suscribe un enlace HTTPS .ics para actualizar sus bloqueos automáticamente cada 15 minutos; también puedes sincronizar ahora.</p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
        <input type="url" aria-label="Enlace del calendario" value={externalIcsUrl} onChange={(e) => setExternalIcsUrl(e.target.value)} placeholder="https://.../calendar.ics" className="min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-500" />
        <input type="text" aria-label="Nombre del calendario" value={externalIcsTitle} onChange={(e) => setExternalIcsTitle(e.target.value)} placeholder="Nombre (opcional)" className="min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-500" />
        <button type="button" disabled={icsBusy || !externalIcsUrl.trim()} onClick={() => void subscribeIcs()} className="min-h-11 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">Suscribir enlace</button>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <label className="relative inline-flex min-h-11 cursor-pointer focus-within:ring-2 focus-within:ring-amber-400 items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-zinc-200 hover:bg-zinc-800"><Upload className="h-3.5 w-3.5" /> Importar archivo .ics<input type="file" accept=".ics,text/calendar" className="sr-only" disabled={icsBusy} onChange={(e) => { void importIcs(e.target.files?.[0]); e.currentTarget.value = ''; }} /></label>
        <button type="button" disabled={icsBusy} onClick={() => void handleIcsLink()} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"><Link className="h-3.5 w-3.5" /> Copiar mi enlace ICS</button>
        {icsUrl && <a className="basis-full truncate text-xs text-sky-300 underline" href={icsUrl} target="_blank" rel="noreferrer">{icsUrl}</a>}
      </div>
      {calendarFeeds.length > 0 && <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
        {calendarFeeds.map((feed) => <div key={feed.id} className="flex min-w-0 flex-wrap items-center gap-2 p-3">
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-zinc-200">{feed.title}</p><p className="truncate text-xs text-zinc-400">{feed.last_error || `Última sincronización: ${feed.last_synced_at ? new Date(feed.last_synced_at).toLocaleString('es-CL') : 'pendiente'}`}</p></div>
          <button type="button" disabled={icsBusy} onClick={() => void syncFeed(feed)} title="Sincronizar ahora" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"><RefreshCw className="h-4 w-4" /></button>
          <button type="button" disabled={icsBusy} onClick={() => void deleteFeed(feed)} title="Quitar calendario" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"><Trash className="h-4 w-4" /></button>
        </div>)}
      </div>}
    </section>
  );
}
