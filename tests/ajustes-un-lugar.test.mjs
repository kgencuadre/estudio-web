// Ajustes: un solo lugar, con el estado de cada conexión.
// Uso: node --test tests/ajustes-un-lugar.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
const NAMES = ['Contraseña', 'Huella o Face ID', 'Correo', 'Google Drive', 'Inteligencia artificial', 'WhatsApp', 'Instagram', 'Respaldo', 'Actualizaciones'];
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

async function open(width = 375) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${server.url}/admin?tab=settings`, { waitUntil: 'networkidle' });
  return page;
}

for (const width of [360, 375, 768, 1280]) {
  test(`ajustes a ${width} px pasa el medidor`, async () => {
    const page = await open(width);
    assert.deepEqual(await page.evaluate(measurePage), CLEAN);
    await page.context().close();
  });
}

test('cada conexión dice si está conectada, falta o dio error', async () => {
  const page = await open();
  const rows = page.getByRole('list', { name: 'Estado de las conexiones' }).getByRole('listitem');
  await rows.first().waitFor();
  const texts = await rows.allTextContents();
  assert.equal(texts.length, NAMES.length);
  NAMES.forEach((name, index) => {
    assert.ok(texts[index].includes(name), `${name}: ${texts[index]}`);
    assert.match(texts[index], /Conectado|Falta|Error/);
  });
  await page.context().close();
});

test('desde el estado del correo se llega a configurarlo', async () => {
  const page = await open();
  await page.getByRole('button', { name: 'Configurar Correo' }).click();
  await page.waitForURL(/tab=emails/);
  await page.context().close();
});
