// El título de la pestaña no parpadea: el del servidor y el de la pantalla son el mismo.
// Uso: node --test tests/titulos.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const NAME = 'Foto Ejemplo Aurora';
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

async function titlesSeen(path) {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    window.titles = [];
    const record = () => document.title && window.titles.at(-1) !== document.title && window.titles.push(document.title);
    new MutationObserver(record).observe(document, { subtree: true, childList: true, characterData: true });
  });
  const page = await context.newPage();
  await page.goto(`${server.url}${path}`, { waitUntil: 'networkidle' });
  const titles = await page.evaluate(() => window.titles);
  await context.close();
  return titles;
}

for (const path of ['/', '/about', '/blog', '/cliente', '/cliente/galeria/galeria-de-ejemplo', '/chat', '/admin', '/admin-chat', '/no-existe']) {
  test(`${path} mantiene un solo título con el nombre del negocio`, async () => {
    const titles = await titlesSeen(path);
    assert.equal(titles.length, 1, titles.join(' → '));
    assert.ok(titles[0].endsWith(NAME), titles[0]);
    assert.equal(titles[0].split(NAME).length, 2, titles[0]);
  });
}
