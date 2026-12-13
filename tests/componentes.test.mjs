// Componentes comunes en un navegador real: teclado y medidas. Necesita frontend/dist al día.
// Uso: node --test tests/componentes.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
let server;
let browser;
let page;

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  page = await browser.newPage({ viewport: { width: 375, height: 800 } });
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/muestra`, { waitUntil: 'networkidle' });
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

const button = (name) => page.getByRole('button', { name, exact: true });
const focused = () => page.evaluate(() => document.activeElement?.textContent.trim());

// El aviso «close» del <dialog> llega un instante después de ocultarse.
const settle = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 50)))));

async function openWithKeyboard(name) {
  await button(name).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
}

for (const name of ['Abrir ventana', 'Abrir hoja inferior', 'Borrar ejemplo']) {
  test(`«${name}» se abre con teclado, atrapa el foco y Escape lo devuelve`, async () => {
    await openWithKeyboard(name);
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press('Tab');
      const outside = await page.evaluate(() => {
        const active = document.activeElement;
        return active !== document.body && !active.closest('dialog');
      });
      assert.equal(outside, false, 'el foco salió de la ventana');
    }
    assert.deepEqual(await page.evaluate(measurePage), CLEAN);
    const solid = await page.getByRole('dialog').evaluate((node) => getComputedStyle(node).backgroundColor !== 'rgba(0, 0, 0, 0)');
    assert.ok(solid, 'la ventana salió transparente');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal(await focused(), name);
    await settle();
  });
}

test('confirmar muestra un aviso anunciado que se puede cerrar', async () => {
  await openWithKeyboard('Borrar ejemplo');
  await button('Sí, borrar').click();
  await page.getByRole('status').getByText('Ejemplo borrado').waitFor();
  await button('Cerrar aviso').click();
  await page.getByText('Ejemplo borrado').waitFor({ state: 'hidden' });
  await settle();
});

test('el campo y el selector tienen nombre y anuncian el error', async () => {
  const field = page.getByLabel('Teléfono');
  assert.equal(await field.getAttribute('aria-invalid'), 'true');
  const described = await field.getAttribute('aria-describedby');
  assert.match(await page.locator(`[id="${described}"]`).innerText(), /Escribe/);
  await page.getByLabel('Servicio').selectOption({ label: 'Retrato' });
});

for (const width of [360, 375, 768, 1280]) {
  test(`sin fallos visuales a ${width} px`, async () => {
    await page.setViewportSize({ width, height: 800 });
    assert.deepEqual(await page.evaluate(measurePage), CLEAN);
    const short = await page.$$eval('input:not([type=color]), select, textarea', (nodes) => nodes.filter((node) => node.checkVisibility() && node.getBoundingClientRect().height < 44).map((node) => node.outerHTML.slice(0, 120)));
    assert.deepEqual(short, [], 'campos de menos de 44 px');
  });
}
