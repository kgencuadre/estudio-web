import { useEffect, useRef, type KeyboardEvent } from 'react';

const NARROW = '(max-width: 639px)';
const TABBABLE = 'a[href], button:not([disabled]), input:not([type="file"]):not([disabled])';

// La burbuja y la ventana: el foco entra al abrir, vuelve al cerrar y en el celular no se sale.
export function useChatFocus(open: boolean, fullPage: boolean, overForm: boolean) {
  const bubble = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const modal = !fullPage && window.matchMedia(NARROW).matches;

  useEffect(() => {
    if (fullPage) return;
    if (open && !wasOpen.current) {
      // En el celular no se enfoca el campo: sacaría el teclado encima de la conversación.
      const field = window.matchMedia(NARROW).matches ? null : dialog.current?.querySelector<HTMLElement>('input[type="text"]');
      (field ?? dialog.current)?.focus();
    }
    if (!open && wasOpen.current) {
      if (!bubble.current) return;
      bubble.current.focus();
    }
    wasOpen.current = open;
  }, [open, fullPage, overForm]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!modal || event.key !== 'Tab') return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(TABBABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const leaving = event.shiftKey ? active === first || active === event.currentTarget : active === last;
    if (!leaving) return;
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  };

  return { bubble, dialog, modal, onKeyDown };
}
