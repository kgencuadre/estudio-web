/** Color de marca: deriva variantes legibles (contraste WCAG) para cada tema. */
export type Theme = 'dark' | 'light';

export const DEFAULT_BRAND = '#fbbf24';

/** Fondos de cada tema (bg, surface, surface-2). Deben coincidir con tokens.css. */
export const SURFACES: Record<Theme, readonly string[]> = {
  dark: ['#09090b', '#18181b', '#27272a'],
  light: ['#fafaf9', '#ffffff', '#f0efed'],
};

const MIN_TEXT_CONTRAST = 4.5;
const MIX_STEP = 0.05;
const HOVER_MIX = 0.18;
const HEX = /^#[0-9a-f]{6}$/i;

function channels(hex: string): number[] {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((digit) => digit + digit).join('')}` : hex;
  return [1, 3, 5].map((at) => parseInt(full.slice(at, at + 2), 16));
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

function mix(from: string, to: string, amount: number): string {
  const target = channels(to);
  return `#${channels(from)
    .map((value, i) => Math.round(value + (target[i] - value) * amount).toString(16).padStart(2, '0'))
    .join('')}`;
}

function readableOn(brand: string, theme: Theme): string {
  const toward = theme === 'dark' ? '#ffffff' : '#000000';
  for (let amount = 0; amount < 1; amount += MIX_STEP) {
    const candidate = mix(brand, toward, amount);
    if (SURFACES[theme].every((back) => contrast(candidate, back) >= MIN_TEXT_CONTRAST)) return candidate;
  }
  return toward;
}

export function brandTokens(color: string | undefined, theme: Theme) {
  const brand = color && HEX.test(color) ? color.toLowerCase() : DEFAULT_BRAND;
  const dark = contrast('#09090b', brand);
  const onBrand = dark >= MIN_TEXT_CONTRAST ? '#09090b' : contrast('#ffffff', brand) >= MIN_TEXT_CONTRAST ? '#ffffff' : '#000000';
  // El tono al pasar el puntero se aleja del texto, así nunca pierde contraste.
  const brandHover = mix(brand, onBrand === '#ffffff' ? '#000000' : '#ffffff', HOVER_MIX);
  return { brand, onBrand, brandHover, brandText: readableOn(brand, theme) };
}
