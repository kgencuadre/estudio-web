import { useState } from 'react';
import type React from 'react';
import { t } from '../../../../lib/terms';
import type { Borrador, Rapida } from './useRapidas';

const FIELD = 'min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-white focus:border-emerald-500 focus:outline-none sm:text-sm';
const BUTTON = 'inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-semibold';

type Props = {
  reply?: Rapida;
  onSave: (draft: Borrador) => Promise<void>;
  onRemove: (id: number) => Promise<void>;
  onClose: () => void;
};

export function Editor({ reply, onSave, onRemove, onClose }: Props) {
  const [shortcut, setShortcut] = useState(reply?.shortcut ?? '');
  const [text, setText] = useState(reply?.text ?? '');
  const [file, setFile] = useState<File>();
  const [removePhoto, setRemovePhoto] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
      setBusy(false);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void run(() => onSave({ id: reply?.id, shortcut, text, file, removePhoto }));
  };

  return (
    <form onSubmit={submit} aria-label="Respuesta rápida" className="space-y-2 p-3 text-xs text-zinc-300">
      <label className="block">
        Atajo (sin espacios)
        <input autoFocus required maxLength={33} value={shortcut} onChange={(e) => setShortcut(e.target.value)} placeholder="precio" className={`${FIELD} mt-1`} />
      </label>
      <label className="block">
        Texto
        <textarea required maxLength={4000} rows={3} value={text} onChange={(e) => setText(e.target.value)} className={`${FIELD} mt-1 py-2`} />
      </label>
      <p className="text-zinc-400">{t('Se rellenan solos: {nombre} del {cliente}, {precio} y {saldo}.')}</p>
      <label className="block">
        Foto (opcional)
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0])} className="mt-1 block min-h-11 w-full text-zinc-300 file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-zinc-800 file:px-3 file:text-zinc-100" />
      </label>
      {reply?.photo_url && !file && (
        <label className="flex min-h-11 items-center gap-2">
          <img src={reply.photo_url} alt="Foto guardada" className="h-11 w-11 rounded-lg object-cover" />
          <input type="checkbox" checked={removePhoto} onChange={(e) => setRemovePhoto(e.target.checked)} className="h-5 w-5" />
          Quitar la foto
        </label>
      )}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      <div className="sticky bottom-0 -mx-3 -mb-3 flex flex-wrap gap-2 bg-zinc-900 px-3 py-2">
        <button type="submit" disabled={busy} className={`${BUTTON} bg-emerald-500 text-zinc-950 disabled:opacity-50`}>Guardar</button>
        <button type="button" onClick={onClose} className={`${BUTTON} border border-zinc-700`}>Cancelar</button>
        {reply && (
          <button type="button" disabled={busy} onClick={() => (confirming ? void run(() => onRemove(reply.id)) : setConfirming(true))} className={`${BUTTON} ml-auto border border-red-500/40 text-red-300`}>
            {confirming ? 'Sí, borrar' : 'Borrar'}
          </button>
        )}
      </div>
    </form>
  );
}
