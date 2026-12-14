// P070: respuestas rápidas con «/», foto y variables.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.CAPTURAS;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
let server;
let browser;
let chat;

before(async () => {
  server = await startSampleServer(ROOT);
  browser = await launchBrowser();
  const response = await fetch(`${server.url}/api/admin/conversations`, { headers: { Authorization: `Bearer ${server.token}` } });
  chat = (await response.json()).find((c) => c.session_key === 'ejemplo-web');
});

after(async () => {
  await browser?.close();
  await server?.stop();
});

async function openChat(width) {
  const context = await browser.newContext({ viewport: { width, height: 780 } });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  await page.goto(`${server.url}/admin?tab=chats&conversation=${chat.id}`, { waitUntil: 'networkidle' });
  return page;
}

async function assertClean(page, label) {
  const result = await page.evaluate(measurePage);
  assert.deepEqual(result, { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] }, label);
}

const shot = (page, name) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
const box = (page) => page.getByRole('textbox', { name: 'Mensaje', exact: true });

test('se crea desde «/», y /precio inserta el texto con el nombre', async () => {
  const page = await openChat(375);
  await box(page).fill('/');
  await page.getByText('Aún no hay respuestas rápidas.').waitFor();
  await page.getByRole('button', { name: 'Nueva respuesta rápida' }).click();
  await page.getByLabel('Atajo (sin espacios)').fill('precio');
  await page.getByLabel('Texto', { exact: true }).fill('Hola {nombre}, el valor es {precio}.');
  await page.getByLabel('Foto (opcional)').setInputFiles({ name: 'muestra.png', mimeType: 'image/png', buffer: PNG });
  await assertClean(page, 'editor');
  await shot(page, 'editor-375');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.locator('[data-rapida]').waitFor();

  await box(page).fill('/precio');
  await assertClean(page, 'lista');
  await shot(page, 'lista-375');
  await page.locator('[data-rapida]').click();
  await page.getByText('📎 precio.webp').waitFor();
  assert.match(await box(page).inputValue(), /^Hola Ana Ejemplo, el valor es /);
  assert.equal(await page.locator('[data-rapidas]').count(), 0);
  await shot(page, 'insertada-375');

  await page.getByRole('button', { name: 'Enviar mensaje' }).click();
  await page.locator('[data-mensaje]').filter({ hasText: 'Hola Ana Ejemplo' }).locator('img').waitFor();
  await page.context().close();
});

for (const width of [360, 768, 1280]) {
  test(`la lista y el editor se ven bien (${width})`, async () => {
    const page = await openChat(width);
    await box(page).fill('/pre');
    await page.locator('[data-rapida]').waitFor();
    await assertClean(page, `lista ${width}`);
    await shot(page, `lista-${width}`);
    await page.getByRole('button', { name: 'Editar /precio' }).click();
    await assertClean(page, `editor ${width}`);
    await shot(page, `editor-${width}`);
    await page.context().close();
  });
}

test('en el computador Enter inserta el primer atajo, y se puede borrar', async () => {
  const page = await openChat(1280);
  await box(page).fill('/pre');
  await page.locator('[data-rapida]').waitFor();
  await box(page).press('Enter');
  assert.match(await box(page).inputValue(), /^Hola Ana Ejemplo/);

  await page.getByRole('button', { name: 'Quitar adjunto' }).click();
  await box(page).fill('/');
  await page.getByRole('button', { name: 'Editar /precio' }).click();
  await page.getByRole('button', { name: 'Borrar' }).click();
  await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await page.getByText('Aún no hay respuestas rápidas.').waitFor();
  await page.context().close();
});
