import { useRef, type KeyboardEvent, type ReactNode, type TouchEvent } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Photo } from '../types';

const ROUND = 'flex min-h-(--ui-tap) min-w-(--ui-tap) items-center justify-center rounded-full bg-zinc-800 text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
// Píxeles de recorrido para que un roce no cuente como gesto.
const SWIPE_SIDE = 50;
const SWIPE_CLOSE = 90;

/** Deslizar de lado cambia de foto y hacia abajo cierra. Con dos dedos o con zoom no hace nada. */
function useSwipe(onSide: (delta: number) => void, onDown: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (event: TouchEvent) => {
      const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
      start.current = event.touches.length === 1 && !zoomed ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
    },
    onTouchEnd: (event: TouchEvent) => {
      const from = start.current;
      start.current = null;
      if (!from) return;
      const dx = event.changedTouches[0].clientX - from.x;
      const dy = event.changedTouches[0].clientY - from.y;
      if (Math.abs(dx) > SWIPE_SIDE && Math.abs(dx) > Math.abs(dy)) onSide(dx < 0 ? 1 : -1);
      else if (dy > SWIPE_CLOSE && dy > Math.abs(dx)) onDown();
    },
  };
}

type Props = {
  photos: Photo[];
  index: number | null;
  onChange: (index: number | null) => void;
  label?: string;
  source?: (photo: Photo) => string;
  footer?: (photo: Photo) => ReactNode;
};

export function PhotoViewer({ photos, index, onChange, label = 'Visor de fotografía del portafolio', source = (photo) => photo.url, footer }: Props) {
  const total = photos.length;
  // Al quitar una favorita la lista se acorta: se queda en la última.
  const current = index === null || total === 0 ? null : Math.min(index, total - 1);
  const photo = current === null ? null : photos[current];
  const step = (delta: number) => { if (current !== null) onChange((current + delta + total) % total); };
  const swipe = useSwipe(step, () => onChange(null));
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'ArrowRight') step(1);
  };

  return (
    <dialog
      ref={(el) => {
        if (el && photo && !el.open) el.showModal();
        else if (el && !photo && el.open) el.close();
      }}
      onClose={() => onChange(null)}
      onKeyDown={onKeyDown}
      aria-label={label}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="visor-fotos h-full w-full select-none"
    >
      {photo && current !== null && (
        <div className="grid h-full w-full grid-rows-[auto_minmax(0,1fr)_auto] gap-3 p-3 sm:gap-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-zinc-800 px-3 py-1.5 text-sm text-white">{current + 1} / {total}</span>
            <button type="button" onClick={() => onChange(null)} aria-label="Cerrar visor" className={ROUND}><X className="h-5 w-5" aria-hidden="true" /></button>
          </div>
          <div className="relative flex min-h-0 touch-pinch-zoom items-center justify-center" onClick={(event) => { if (event.target === event.currentTarget) onChange(null); }} {...swipe}>
            <img src={source(photo)} alt={photo.original_name} draggable={false} className="max-h-full max-w-full rounded-ui-sm object-contain" />
            {total > 1 && <button type="button" onClick={() => step(-1)} aria-label="Foto anterior" className={`absolute left-0 ${ROUND}`}><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>}
            {total > 1 && <button type="button" onClick={() => step(1)} aria-label="Foto siguiente" className={`absolute right-0 ${ROUND}`}><ChevronRight className="h-6 w-6" aria-hidden="true" /></button>}
          </div>
          <div>{footer?.(photo)}</div>
        </div>
      )}
    </dialog>
  );
}
