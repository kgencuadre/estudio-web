import { brandTokens, isTheme, type Theme } from './brand';

/** Pone el tema y el color de marca elegidos en los ajustes sobre la página. */
export function applyTheme(theme: string | undefined, brandColor: string | undefined): void {
  const name: Theme = isTheme(theme) ? theme : 'dark';
  const tokens = brandTokens(brandColor, name);
  const root = document.documentElement;
  root.dataset.theme = name;
  root.style.setProperty('--ui-brand', tokens.brand);
  root.style.setProperty('--ui-on-brand', tokens.onBrand);
  root.style.setProperty('--ui-brand-hover', tokens.brandHover);
  root.style.setProperty('--ui-brand-text', tokens.brandText);
}

export function clearTheme(): void {
  const root = document.documentElement;
  delete root.dataset.theme;
  ['--ui-brand', '--ui-on-brand', '--ui-brand-hover', '--ui-brand-text'].forEach((name) => root.style.removeProperty(name));
}
