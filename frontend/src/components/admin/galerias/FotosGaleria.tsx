import { t } from '../../../lib/terms';
import { Heart, Star, Trash2 } from 'lucide-react';
import type { Gallery } from '../../../types';
import type { GalleriesTabProps } from './tipos';

type Props = Pick<GalleriesTabProps, 'onToggleFeatured' | 'onDeletePhoto'> & { g: Gallery };

export function FotosGaleria({ g, onToggleFeatured, onDeletePhoto }: Props) {
  return (
    <div className="max-h-72 divide-y divide-zinc-800/70 overflow-y-auto border-t border-zinc-800/80 bg-zinc-950/60">
      {g.photos.map((ph, idx) => (
        <div
          key={ph.id}
          className="flex items-center justify-between gap-3 px-4 py-2 transition hover:bg-zinc-900/70"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="w-5 text-right text-xs text-zinc-500">{idx + 1}</span>
            <img
              src={ph.url}
              alt={ph.original_name}
              className="h-11 w-11 shrink-0 rounded-lg border border-zinc-800 object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-zinc-200">{ph.original_name || ph.filename}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-400">
                  {ph.storage_type === 'drive' ? 'Google Drive' : 'Disco Local'}
                </span>
                {ph.is_client_favorite && (
                  <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-xs font-medium text-rose-300">
                    <Heart className="h-2.5 w-2.5 fill-current" /> {t('Favorita {del|de la:cliente} {cliente}')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFeatured(ph.id)}
              title={ph.is_portfolio_featured ? 'Quitar del portafolio público' : 'Destacar en portafolio público'}
              className={`min-h-11 min-w-11 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition ${
                ph.is_portfolio_featured
                  ? 'bg-amber-400 text-zinc-950'
                  : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-amber-300'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${ph.is_portfolio_featured ? 'fill-current' : ''}`} />
              <span>{ph.is_portfolio_featured ? 'En Web' : 'Portafolio'}</span>
            </button>
            <button
              type="button"
              onClick={() => onDeletePhoto(ph.id)}
              title="Eliminar esta foto"
              className="min-h-11 min-w-11 rounded-lg bg-zinc-900 p-1.5 text-zinc-400 transition hover:bg-red-500/15 hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
