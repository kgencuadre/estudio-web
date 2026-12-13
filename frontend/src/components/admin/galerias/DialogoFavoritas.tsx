import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { Gallery } from '../../../types';

export function DialogoFavoritas({ favoritesGallery, onClose }: { favoritesGallery: Gallery; onClose: () => void }) {
  const [favoritesCopied, setFavoritesCopied] = useState(false);
  const [favoritesCopyError, setFavoritesCopyError] = useState('');

  const favoritesText = (favoritesGallery?.photos || [])
    .filter((photo) => photo.is_client_favorite)
    .map((photo) => (photo.original_name || photo.filename).replace(/\.[^.]+$/, ''))
    .join(', ');

  const copyFavorites = async () => {
    try {
      await navigator.clipboard.writeText(favoritesText);
      setFavoritesCopied(true);
      setFavoritesCopyError('');
      window.setTimeout(() => setFavoritesCopied(false), 2200);
    } catch {
      setFavoritesCopyError('No se pudo copiar automáticamente. Selecciona el texto y cópialo manualmente.');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="gallery-favorites-title" className="w-full max-w-xl rounded-2xl border border-zinc-700 bg-zinc-900 p-5 text-zinc-100 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-300">Favoritos de la galería</p>
            <h2 id="gallery-favorites-title" className="mt-1 text-lg font-semibold text-white">{favoritesGallery.title}</h2>
          </div>
          <button type="button" onClick={() => onClose()} aria-label="Cerrar favoritos" className="min-h-11 min-w-11 rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white"> <X className="h-5 w-5" /></button>
        </div>
        <label htmlFor="gallery-favorite-names" className="mt-5 block text-sm font-medium text-zinc-200">Nombres separados por comas</label>
        <textarea id="gallery-favorite-names" autoFocus readOnly value={favoritesText} rows={4} placeholder="Aún no hay fotos favoritas en esta galería." className="mt-2 w-full resize-y rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-3 font-mono text-sm leading-6 text-white placeholder:text-zinc-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400" />
        {favoritesCopyError && <p role="alert" className="mt-2 text-sm text-amber-200">{favoritesCopyError}</p>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => onClose()} className="min-h-11 min-w-11 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800">Cerrar</button>
          <button type="button" onClick={copyFavorites} disabled={!favoritesText} className="min-h-11 min-w-11 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50">
            {favoritesCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {favoritesCopied ? 'Copiado' : 'Copiar texto'}
          </button>
        </div>
      </section>
    </div>
  );
}
