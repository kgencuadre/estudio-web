// En Android la barra del navegador tapa parte de 100vh: el chat se mide con el alto visible.
// Uso: node --test tests/bandeja-android.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

let server;
let browser;

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(route) {
  const context = await browser.newContext({ viewport: { width: 375, height: 640 }, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  await page.goto(`${server.url}${route}`, { waitUntil: 'load' });
  return page;
}

// El navegador de pruebas no tiene barra que esconder (vh = dvh): se mira qué regla de alto gana.
function winningHeight(element) {
  let winner = '';
  const walk = (rules) => {
    for (const rule of rules) {
      if (rule.selectorText && rule.style.height && element.matches(rule.selectorText)) winner = rule.style.height;
      if (rule.cssRules?.length) walk(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) walk(sheet.cssRules);
  return winner;
}

for (const route of ['/admin-chat', '/admin?tab=chats', '/chat']) {
  test(`${route} usa el alto visible, no el de la pantalla entera`, async () => {
    const page = await open(route);
    const root = page.locator(route === '/chat' ? '#root > main' : '#root > div').first();
    await root.waitFor();
    assert.equal(await root.evaluate(winningHeight), '100dvh');
  });
}

for (const route of ['/admin-chat', '/admin?tab=chats']) {
  test(`${route} encoge la página cuando se abre el teclado`, async () => {
    const page = await open(route);
    const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
    assert.match(viewport, /interactive-widget=resizes-content/);
  });
}
