// Abre el Chrome instalado en un perfil temporal y vacío (no toca las sesiones del dueño).
import { createRequire } from 'node:module';

const requireFromWeb = createRequire(new URL('../../frontend/package.json', import.meta.url));

export function launchBrowser() {
  const { chromium } = requireFromWeb('playwright-core');
  return chromium.launch({ channel: 'chrome', headless: true });
}
