// P107b: tablero Kanban en computador y celular; reordenar, mover y listón 01 §G.
// Uso: node --test tests/tablero-kanban.test.mjs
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

async function openBoard(width) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1280, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/admin?tab=tablero`, { waitUntil: 'networkidle' });
  await page.locator('[data-columna]:visible').first().waitFor();
  return { context, page };
}

for (const width of [360, 375, 768, 1280]) {
  test(`tablero cumple el listón visual en ${width}px`, async () => {
    const { context, page } = await openBoard(width);
    assert.deepEqual(await page.evaluate(measurePage), CLEAN);
    await context.close();
  });
}

test('crear, renombrar, reordenar columnas y mover tarjeta con «Mover a…» persiste tras recargar', async () => {
  const { context, page } = await openBoard(375);

  await page.getByRole('button', { name: 'Nueva columna' }).click();
  await page.getByLabel('Nombre de la nueva columna').fill('Por revisar');
  await page.getByRole('button', { name: 'Crear columna' }).click();
  await page.getByRole('tab', { name: /Por revisar/ }).waitFor();

  await page.getByRole('button', { name: 'Renombrar columna Por revisar' }).locator('visible=true').first().click();
  await page.getByRole('textbox', { name: 'Nombre de columna' }).locator('visible=true').fill('Control final');
  await page.getByRole('button', { name: 'Guardar nombre de columna' }).locator('visible=true').click();
  await page.getByRole('tab', { name: /Control final/ }).waitFor();

  await page.getByRole('button', { name: 'Mover columna Control final a la izquierda' }).locator('visible=true').click();

  await page.getByRole('button', { name: 'Nueva tarjeta' }).locator('visible=true').click();
  await page.getByRole('textbox', { name: 'Título de la tarjeta' }).locator('visible=true').fill('Sesión familia Pérez');
  await page.getByRole('button', { name: 'Añadir tarjeta' }).locator('visible=true').click();
  await page.getByText('Sesión familia Pérez').locator('visible=true').waitFor();

  await page.getByRole('button', { name: 'Mover a…' }).locator('visible=true').first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await dialog.getByRole('button', { name: 'Por editar' }).click();

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /Por editar \(1\)/ }).waitFor();
  await page.getByRole('tab', { name: /Control final \(0\)/ }).waitFor();
  await page.getByText('Sesión familia Pérez').locator('visible=true').waitFor();

  // Abrir detalle de tarjeta y comprobar listón visual del diálogo
  await page.getByRole('button', { name: 'Sesión familia Pérez', exact: true }).locator('visible=true').click();
  await page.getByRole('dialog', { name: 'Detalle de Sesión familia Pérez' }).waitFor();
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await page.getByRole('button', { name: 'Cerrar detalle de tarjeta' }).click();

  await context.close();
});
