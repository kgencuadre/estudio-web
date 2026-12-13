// Editor de la web: vista previa en vivo, aviso de cambios sin guardar y medidor.
// Uso: node --test tests/editor-web.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
const NEW_TITLE = 'Título nuevo sin guardar';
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
  await page.goto(`${server.url}/admin?tab=website`, { waitUntil: 'networkidle' });
  return page;
}
const preview = (page) => page.frameLocator('iframe[title="Vista previa de tu web"]');
const savedTitle = async () => (await (await fetch(`${server.url}/api/studio`)).json()).content.hero_title;
const title = (page) => page.getByLabel('Título de portada');

for (const width of [375, 1280]) {
  test(`a ${width} px el título nuevo se ve en la vista previa antes de guardar`, async () => {
    const page = await open(width);
    const before = await savedTitle();
    await title(page).fill(NEW_TITLE);
    if (width < 1280) await page.getByRole('button', { name: 'Vista previa' }).click();
    await preview(page).getByRole('heading', { name: NEW_TITLE }).waitFor();
    assert.equal(await savedTitle(), before);
    await page.context().close();
  });
}

test('avisa de los cambios sin guardar y deja descartarlos', async () => {
  const page = await open();
  const warning = page.getByText('Tienes cambios sin guardar');
  assert.equal(await warning.count(), 0);
  const original = await title(page).inputValue();
  await title(page).fill(NEW_TITLE);
  await warning.waitFor();

  // Cambiar de sección pregunta antes de perder lo escrito.
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Inicio', exact: true }).click();
  assert.equal(await title(page).inputValue(), NEW_TITLE);

  await page.getByRole('button', { name: 'Descartar' }).click();
  assert.equal(await title(page).inputValue(), original);
  assert.equal(await warning.count(), 0);
  await page.context().close();
});

test('el botón de guardar sigue a la vista al bajar por el formulario', async () => {
  for (const width of [375, 1280]) {
    const page = await open(width);
    await title(page).fill(NEW_TITLE);
    await page.getByLabel('Pie de foto de portada').scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(300);
    const visible = await page.getByRole('button', { name: 'Guardar cambios' }).evaluate((button) => {
      const { x, y, width: w, height: h } = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(x + w / 2, y + h / 2));
    });
    assert.ok(visible, `tapado o fuera de pantalla a ${width} px`);
    await page.context().close();
  }
});

test('guardar quita el aviso y publica el cambio', async () => {
  const page = await open();
  await title(page).fill(NEW_TITLE);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.getByText('Tienes cambios sin guardar').waitFor({ state: 'detached' });
  assert.equal(await savedTitle(), NEW_TITLE);
  await page.context().close();
});

for (const width of [360, 375, 768, 1280]) {
  test(`el editor pasa el medidor a ${width} px`, async () => {
    const page = await open(width);
    await title(page).fill(NEW_TITLE);
    for (const summary of await page.locator('details:not([open]) > summary').all()) if (await summary.isVisible()) await summary.click();
    const { overflows, smallButtons, smallText, unnamedButtons } = await page.evaluate(measurePage);
    assert.deepEqual({ overflows, smallButtons, smallText, unnamedButtons }, CLEAN);
    await page.context().close();
  });
}
