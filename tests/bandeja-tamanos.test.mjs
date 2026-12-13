// La bandeja y la entrada al panel pasan el medidor (botones de 44 px y letra de 12 px).
// Uso: node --test tests/bandeja-tamanos.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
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

async function measure(path, width, { owner = true, thread = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1280, serviceWorkers: 'block' });
  if (owner) await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(server.url + path, { waitUntil: 'networkidle' });
  if (thread) await page.locator('[data-conversacion]').first().click();
  await page.waitForTimeout(400);
  const result = await page.evaluate(measurePage);
  await context.close();
  return result;
}

for (const width of [375, 1280]) {
  test(`entrada al panel a ${width}`, async () => assert.deepEqual(await measure('/admin', width, { owner: false }), CLEAN));
  for (const path of ['/admin?tab=chats', '/admin-chat']) {
    test(`${path} a ${width}`, async () => assert.deepEqual(await measure(path, width), CLEAN));
  }
}

test('el hilo abierto en el celular', async () => assert.deepEqual(await measure('/admin?tab=chats', 375, { thread: true }), CLEAN));
