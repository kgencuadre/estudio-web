// Sin galerías privadas, las fotos de la web se suben desde «Web principal».
// Uso: node --test tests/portafolio.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
let server;
let browser;
let jpeg;

const api = async (path, method = 'GET', body) => {
  const response = await fetch(`${server.url}${path}`, {
    method, headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  });
  return response.json();
};

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  const sample = await api('/api/galleries/galeria-de-ejemplo');
  jpeg = Buffer.from(await (await fetch(`${server.url}${sample.photos[0].url}`)).arrayBuffer());
  await api('/api/admin/site-settings', 'PUT', { rubro: 'salon' });
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

test('un salón sube y quita fotos de sus trabajos', async () => {
  const context = await browser.newContext({ viewport: { width: 375, height: 800 }, reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto(`${server.url}/admin?tab=website`, { waitUntil: 'networkidle' });
  await page.getByLabel('Fotos para la web').setInputFiles({ name: 'corte.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await page.getByRole('img', { name: 'corte.jpg' }).waitFor();
  assert.equal((await api('/api/studio')).portfolio.length, 1);
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await page.getByRole('button', { name: 'Quitar corte.jpg' }).click();
  await page.getByRole('img', { name: 'corte.jpg' }).waitFor({ state: 'detached' });
  assert.equal((await api('/api/studio')).portfolio.length, 0);
  await context.close();
});
