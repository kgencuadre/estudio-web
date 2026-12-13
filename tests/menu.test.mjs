// Encabezado, menú y pie en un navegador real. Necesita frontend/dist al día.
// Uso: node --test tests/menu.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const PAGES = ['/', '/about', '/blog', '/cliente'];
let server;
let browser;
let page;

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  page = await browser.newPage();
  page.setDefaultTimeout(5000);
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

const open = async (path, width) => {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${server.url}${path}`, { waitUntil: 'networkidle' });
};
// Enlaces y botones del encabezado y del pie con menos de 44 px de alto.
const shortTargets = () => page.$$eval('header a, header button, footer a', (nodes) => nodes
  .filter((node) => node.checkVisibility() && node.getBoundingClientRect().height < 44)
  .map((node) => node.textContent.trim()));

for (const path of PAGES) {
  test(`${path}: cabe en los cuatro anchos, en español y sin redes ajenas`, async () => {
    for (const width of [360, 375, 768, 1280]) {
      await open(path, width);
      assert.deepEqual((await page.evaluate(measurePage)).overflows, [], `desborde a ${width}`);
      assert.deepEqual(await shortTargets(), [], `enlaces pequeños a ${width}`);
      const seen = `${await page.title()}\n${await page.locator('body').innerText()}`;
      assert.doesNotMatch(seen, /\babout\b|kg[ .]?encuadre|\bportfolio\b/i);
      assert.equal(await page.locator('a[href*="instagram.com"]').count(), 0);
    }
  });
}

test('en el celular el menú se despliega, se cierra con Escape y devuelve el foco', async () => {
  await open('/', 375);
  const toggle = page.getByRole('button', { name: 'Menú' });
  const link = page.locator('header').getByRole('link', { name: 'Sobre nosotros' });
  assert.equal(await link.isVisible(), false);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await link.isVisible(), true);
  assert.deepEqual(await shortTargets(), []);
  await page.keyboard.press('Escape');
  assert.equal(await link.isVisible(), false);
  assert.equal(await toggle.evaluate((node) => node === document.activeElement), true);
  await toggle.click();
  await link.click();
  await page.waitForURL(/\/about$/);
  assert.equal(await link.isVisible(), false, 'el menú debe cerrarse al navegar');
});

test('en pantalla ancha los enlaces están a la vista y no hay botón de menú', async () => {
  await open('/', 1280);
  assert.equal(await page.getByRole('button', { name: 'Menú' }).isVisible(), false);
  assert.equal(await page.locator('header').getByRole('link', { name: 'Sobre nosotros' }).isVisible(), true);
});
