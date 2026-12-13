// Automatizaciones: frases claras, plantillas, medidor e historial con errores.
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

async function open(tab, width = 375) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${server.url}/admin?tab=${tab}`, { waitUntil: 'networkidle' });
  return page;
}
const openAllDetails = (page) => page.evaluate(() => {
  for (const item of document.querySelectorAll('main details')) item.open = true;
});

for (const width of [360, 375, 768, 1280]) {
  test(`automatizaciones a ${width} px pasa el medidor, con plantillas a la vista`, async () => {
    const page = await open('automations', width);
    await openAllDetails(page);
    await page.getByRole('button', { name: 'Nueva Automatización' }).click();
    assert.deepEqual(await page.evaluate(measurePage), CLEAN);
    await page.context().close();
  });
}

test('cada flujo se lee como «Cuando pasa X, hacer Y»', async () => {
  const page = await open('automations');
  await openAllDetails(page);
  const phrases = await page.locator('[data-frase]').allTextContents();
  assert.equal(phrases.length, await page.getByRole('button', { name: 'Eliminar' }).count());
  for (const phrase of phrases) assert.match(phrase, /^Cuando .+, .+\.$/);
  await page.context().close();
});

test('crear desde plantilla en 375 px toma menos de 6 toques', async () => {
  const page = await open('automations');
  await page.getByRole('button', { name: 'Nueva Automatización' }).click(); // toque 1
  const sent = page.waitForRequest((request) => request.url().endsWith('/api/admin/automations') && request.method() === 'POST');
  await page.getByRole('button', { name: 'Usar plantilla: Recordar entregar las fotos' }).click(); // toque 2
  const payload = (await sent).postDataJSON();
  assert.equal(payload.trigger_type, 'sale_closed');
  assert.equal(payload.is_active, false);
  assert.ok(payload.nodes.some((node) => node.action === 'add_client_note'));
  await page.getByRole('heading', { name: 'Recordar entregar las fotos' }).waitFor(); // queda a la vista, sin abrir nada
  await page.context().close();
});

test('el historial dice claramente cuándo algo falló', async () => {
  const page = await open('automations');
  await page.route('**/api/admin/automations/runs', (route) => route.fulfill({
    json: [{ id: 1, workflow_id: 1, workflow_name: 'Aviso', trigger_type: 'sale_closed', status: 'error', summary: 'Correo falló: sin conexión', created_at: '2026-12-01T10:00:00' }],
  }));
  await page.reload({ waitUntil: 'networkidle' });
  await openAllDetails(page);
  await page.getByText('Falló', { exact: true }).waitFor();
  await page.context().close();
});
