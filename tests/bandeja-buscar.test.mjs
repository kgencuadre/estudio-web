// P069: buscar en todos los mensajes y dentro de un chat, saltando al resultado.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.CAPTURAS;
let server;
let browser;
let chat;

before(async () => {
  server = await startSampleServer(ROOT);
  browser = await launchBrowser();
  const chats = await api('/api/admin/conversations');
  chat = chats.find((c) => c.session_key === 'ejemplo-web');
  // Una respuesta antigua y luego tantas que quede fuera de la primera página.
  await api(`/api/admin/conversations/${chat.id}/reply`, 'POST', { message: 'La clave es girasol azul' });
  for (let i = 0; i < 60; i += 1) {
    await api(`/api/admin/conversations/${chat.id}/reply`, 'POST', { message: `Relleno número ${i}` });
  }
});

after(async () => {
  await browser?.close();
  await server?.stop();
});

async function api(route, method = 'GET', body) {
  const response = await fetch(`${server.url}${route}`, {
    method,
    headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  assert.ok(response.ok, `${method} ${route}: ${response.status}`);
  return response.json();
}

async function openPanel(width, query = '') {
  const context = await browser.newContext({ viewport: { width, height: 780 } });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  await page.goto(`${server.url}/admin?tab=chats${query}`, { waitUntil: 'networkidle' });
  return page;
}

async function assertClean(page, label) {
  const result = await page.evaluate(measurePage);
  assert.deepEqual(result, { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] }, label);
}

const shot = (page, name) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
const marked = (page) => page.locator('[data-mensaje][data-marcado]');

for (const width of [360, 375, 768, 1280]) {
  test(`desde la lista salta al mensaje antiguo (${width})`, async () => {
    const page = await openPanel(width);
    await page.getByPlaceholder('Buscar chat o mensaje...').fill('GIRASOL');
    const found = page.locator('[data-hallazgo]');
    await found.first().waitFor();
    assert.equal(await found.count(), 1);
    await assertClean(page, `lista ${width}`);
    await shot(page, `lista-${width}`);

    await found.first().click();
    await marked(page).waitFor();
    await page.waitForTimeout(600);
    assert.match(await marked(page).innerText(), /girasol azul/);
    assert.equal(await marked(page).evaluate((node) => {
      const box = node.getBoundingClientRect();
      const thread = node.closest('[data-hilo]').getBoundingClientRect();
      return box.top >= thread.top && box.bottom <= thread.bottom;
    }), true, 'el mensaje queda a la vista');
    await assertClean(page, `salto ${width}`);
    await shot(page, `salto-${width}`);
    await page.context().close();
  });
}

test('dentro del chat busca, salta y la señal se apaga', async () => {
  const page = await openPanel(375, `&conversation=${chat.id}`);
  await page.getByRole('button', { name: 'Más acciones' }).click();
  await page.getByRole('menuitem', { name: 'Buscar en el chat' }).click();
  await page.getByRole('searchbox', { name: 'Buscar en este chat' }).fill('girasol');
  await page.locator('[data-hallazgo]').first().waitFor();
  await assertClean(page, 'en el chat');
  await shot(page, 'en-chat-375');

  await page.locator('[data-hallazgo]').first().click();
  await marked(page).waitFor();
  assert.equal(await page.locator('[data-hallazgo]').count(), 0, 'la lista se recoge para ver el hilo');
  await marked(page).waitFor({ state: 'detached', timeout: 5000 });

  await page.getByRole('searchbox', { name: 'Buscar en este chat' }).fill('esto no existe');
  await page.getByText('Ningún mensaje dice eso.').waitFor();
  await page.getByRole('button', { name: 'Cerrar la búsqueda' }).click();
  assert.equal(await page.getByRole('searchbox', { name: 'Buscar en este chat' }).count(), 0);
  await page.context().close();
});
