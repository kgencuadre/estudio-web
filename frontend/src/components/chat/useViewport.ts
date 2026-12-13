import { useEffect, useState, type CSSProperties } from 'react';

/** Alto y posición de lo que de verdad se ve: con el teclado abierto es menos que la pantalla. */
export function useViewportVars(): CSSProperties {
  const [box, setBox] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const read = () => setBox({ height: view.height, top: view.offsetTop });
    read();
    view.addEventListener('resize', read);
    view.addEventListener('scroll', read);
    return () => { view.removeEventListener('resize', read); view.removeEventListener('scroll', read); };
  }, []);
  return { '--chat-height': box ? `${box.height}px` : '100dvh', '--chat-top': `${box?.top ?? 0}px` } as CSSProperties;
}
