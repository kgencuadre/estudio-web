// Se ejecuta dentro de la página (page.evaluate): no puede usar nada de fuera de la función.
export function measurePage() {
  const MIN_TARGET = 44;
  const MIN_FONT = 12;
  const viewport = document.documentElement.clientWidth;

  const describe = (el) => {
    const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const classes = typeof el.className === 'string' ? el.className.split(/\s+/).slice(0, 3).join('.') : '';
    return `${el.tagName.toLowerCase()}${classes ? '.' + classes : ''} "${text}"`;
  };
  const isVisible = (el) => {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height || box.right <= 0 || box.left >= viewport) return false;
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const scrollsOrClips = (el) => {
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      if (getComputedStyle(node).overflowX !== 'visible') return node.getBoundingClientRect().right <= viewport + 1;
    }
    return false;
  };
  const sticksOut = (el) => {
    const box = el.getBoundingClientRect();
    return (box.right > viewport + 1 || box.left < -1) && !scrollsOrClips(el);
  };

  const elements = [...document.body.querySelectorAll('*')].filter((el) => !el.closest('svg') || el.tagName === 'svg');
  const visible = elements.filter(isVisible);
  const wide = visible.filter(sticksOut);
  // Solo el elemento más externo: sus hijos se salen por la misma causa.
  const overflows = wide.filter((el) => !wide.includes(el.parentElement));

  const buttons = visible.filter((el) => el.matches('button, [role="button"], input[type="submit"], input[type="button"], summary'));
  const smallButtons = buttons.filter((el) => {
    const box = el.getBoundingClientRect();
    return Math.round(box.width) < MIN_TARGET || Math.round(box.height) < MIN_TARGET;
  });
  const unnamedButtons = buttons.filter((el) => !(
    el.textContent.trim() || el.getAttribute('aria-label')?.trim() || el.getAttribute('title')?.trim()
    || el.getAttribute('aria-labelledby') || el.value?.trim() || el.querySelector('img[alt]:not([alt=""])')
  ));
  const smallText = visible.filter((el) => (
    [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
    && parseFloat(getComputedStyle(el).fontSize) < MIN_FONT
  ));

  return {
    overflows: overflows.map(describe),
    smallButtons: smallButtons.map(describe),
    smallText: smallText.map(describe),
    unnamedButtons: unnamedButtons.map(describe),
  };
}
