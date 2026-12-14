// P065: lista, conversación y ficha del cliente; las acciones van en un menú.
// Uso: node --test tests/bandeja-pantalla.test.mjs   (necesita frontend/dist al día)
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

async function openThread(width) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1280, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/admin?tab=chats`, { waitUntil: 'networkidle' });
  await page.locator('[data-conversacion]').first().click();
  await page.locator('[data-cabecera]').waitFor();
  return { context, page };
}

const menuButton = (page) => page.getByRole('button', { name: 'Más acciones' });

for (const width of [360, 375, 768, 1280]) {
  test(`cabecera, menú y ficha sin fallos a ${width}`, async () => {
    const { context, page } = await openThread(width);
    const header = await page.locator('[data-cabecera]').boundingBox();
    assert.ok(header.height <= 72, `la cabecera ocupa más de una fila: ${header.height}px`);

    await menuButton(page).click();
    for (const name of ['Ficha del cliente', /Destaca/, /Archivar|Restaurar/, 'Eliminar chat']) {
      await page.getByRole('menuitem', { name }).waitFor();
    }
    assert.deepEqual(await page.evaluate(measurePage), CLEAN);

    await page.getByRole('menuitem', { name: 'Ficha del cliente' }).click();
    const card = page.getByRole('complementary', { name: 'Ficha del cliente' });
    await card.waitFor();
    assert.equal(await page.getByRole('menu').count(), 0, 'el menú quedó abierto');
    await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(measurePage), CLEAN);
    await card.getByRole('button', { name: 'Cerrar ficha' }).click();
    assert.equal(await card.count(), 0);
    await context.close();
  });
}

test('en la ficha se cambia el nombre y se pone y quita una etiqueta', async () => {
  const { context, page } = await openThread(375);
  await page.locator('[data-cabecera] h4').click();
  const card = page.getByRole('complementary', { name: 'Ficha del cliente' });

  await card.getByRole('button', { name: 'Cambiar nombre del contacto' }).click();
  await card.getByRole('textbox', { name: 'Nombre del contacto' }).fill('Nombre De Prueba');
  await card.getByRole('button', { name: 'Guardar nombre' }).click();
  await page.locator('[data-cabecera] h4', { hasText: 'Nombre De Prueba' }).waitFor({ state: 'attached' }); // en el celular la ficha tapa la cabecera

  await card.getByRole('button', { name: 'VIP', exact: true }).click();
  await card.locator('button[aria-pressed="true"]', { hasText: 'VIP' }).waitFor();
  await card.getByRole('button', { name: 'VIP', exact: true }).click();
  await card.locator('button[aria-pressed="false"]', { hasText: 'VIP' }).waitFor();
  await context.close();
});

test('el menú se cierra con Escape', async () => {
  const { context, page } = await openThread(375);
  await menuButton(page).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('menu').count(), 0);
  await context.close();
});
