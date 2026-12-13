import { useCallback, useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Photo } from '../../types';

const ARROW = 'rounded-full bg-zinc-900/90 p-2.5 text-white hover:bg-amber-400 hover:text-zinc-950 sm:p-3';

export function PhotoViewer({ photos, index, onChange }: { photos: Photo[]; index: number | null; onChange: (index: number | null) => void }) {
  const total = photos.length;
  const photo = index === null ? null : photos[index];
  const step = useCallback((delta: number) => {
    if (index !== null && total > 0) onChange((index + delta + total) % total);
  }, [index, total, onChange]);

  useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onChange(null);
      else if (event.key === 'ArrowLeft') step(-1);
      else if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, step, onChange]);

  return (
    <dialog
      ref={(el) => {
        if (el && photo && !el.open) el.showModal();
        else if (el && !photo && el.open) el.close();
      }}
      onClose={() => onChange(null)}
      aria-label="Visor de fotografía del portafolio"
      {...({ closedby: 'any' } as Record<string, string>)}
      className="h-full w-full"
    >
      {photo && (
        <div className="grid h-full w-full grid-rows-[auto_minmax(0,1fr)] gap-3 p-4 sm:gap-5 sm:p-6" onClick={() => onChange(null)}>
          <div className="flex justify-end">
            <button type="button" onClick={() => onChange(null)} aria-label="Cerrar visor" className="flex min-h-(--ui-tap) min-w-(--ui-tap) items-center justify-center rounded-full bg-zinc-800 text-white hover:bg-zinc-700"><X className="h-5 w-5" /></button>
          </div>
          <div className="grid min-h-0 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center justify-items-center gap-2 sm:grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] sm:gap-4">
            {total > 1 ? <button type="button" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Foto anterior" className={ARROW}><ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" /></button> : <span />}
            <img src={photo.url} alt={photo.original_name} onClick={(e) => e.stopPropagation()} className="max-h-[calc(100dvh-8rem)] max-w-full rounded-xl object-contain" />
            {total > 1 ? <button type="button" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Foto siguiente" className={ARROW}><ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" /></button> : <span />}
          </div>
        </div>
      )}
    </dialog>
  );
}
