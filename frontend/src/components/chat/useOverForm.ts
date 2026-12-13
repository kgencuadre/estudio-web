import { useEffect, useState } from 'react';

const BAND = 88; // alto de la franja inferior que ocupan los botones flotantes

function formUnderButtons(): boolean {
  const bottom = window.innerHeight;
  return Array.from(document.querySelectorAll('form, [data-no-floating]')).some((element) => {
    if (element.closest('[data-chat]')) return false;
    const box = element.getBoundingClientRect();
    return box.height > 0 && box.top < bottom - 8 && box.bottom > bottom - BAND;
  });
}

/** Cierto cuando los botones flotantes taparían un formulario de la página. */
export function useOverForm(): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => { frame = 0; setOver(formUnderButtons()); };
    const schedule = () => { frame ||= window.requestAnimationFrame(check); };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame);
    };
  }, []);
  return over;
}
