// App instalable: se puede instalar y sin conexión muestra una pantalla propia.
// Uso: node --test tests/app-instalable.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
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

test('sin conexión se ve un aviso claro que pasa el medidor', async () => {
  const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${server.url}/admin`, { waitUntil: 'networkidle' });
  await page.evaluate(() => Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error('sin service worker')), 5000)),
  ]));

  await context.setOffline(true);
  await page.reload();

  await page.getByRole('heading', { name: 'Sin conexión' }).waitFor();
  assert.deepEqual(await page.evaluate(measurePage), { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] });
  await context.close();
});

test('el manifiesto permite instalarla en la pantalla de inicio', async () => {
  const manifest = await (await fetch(`${server.url}/manifest.webmanifest`)).json();
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512'));
});
