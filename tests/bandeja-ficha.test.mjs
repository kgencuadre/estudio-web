// P073: notas internas, persona a cargo, etapa y seguimiento desde la ficha del chat.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.CAPTURAS;
const NOTE = 'Pide descuento, ofrecer hasta 10%';
let server;
let browser;
let chat;

before(async () => {
  server = await startSampleServer(ROOT);
  browser = await launchBrowser();
  const all = await (await fetch(`${server.url}/api/admin/conversations`, { headers: { Authorization: `Bearer ${server.token}` } })).json();
  chat = all.find((c) => c.session_key === 'ejemplo-web');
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

async function openCard(page) {
  await page.getByRole('button', { name: 'Más acciones' }).click();
  await page.getByRole('menuitem', { name: /^Ficha/ }).click();
  await page.locator('[data-seguimiento] select[name="etapa"]').waitFor();
}

test('la nota, la etapa y el recordatorio se guardan y avisan en la lista', async () => {
  const page = await openChat(1280);
  await openCard(page);
  const card = page.locator('[data-seguimiento]');
  await card.getByLabel('Nota interna').fill(NOTE);
  await card.getByRole('button', { name: 'Guardar nota' }).click();
  await card.getByText(NOTE).waitFor();
  await card.locator('select[name="persona"]').selectOption('Dueño');
  await card.locator('select[name="etapa"]').selectOption('cotizado');
  await card.getByLabel('Recordar el').fill('2020-01-01');
  await card.getByRole('button', { name: 'Guardar seguimiento' }).click();
  await page.locator(`[data-conversacion="${chat.id}"] [data-seguir]`).waitFor();
  assert.equal(await page.locator('[data-hilo], [data-mensajes]').getByText(NOTE).count(), 0, 'la nota no está en el hilo');
  await page.reload({ waitUntil: 'networkidle' });
  await openCard(page);
  assert.equal(await card.locator('select[name="etapa"]').inputValue(), 'cotizado');
  await card.getByText(NOTE).waitFor();
  await page.context().close();
});

for (const width of [360, 375, 768, 1280]) {
  test(`la ficha se ve bien (${width})`, async () => {
    const page = await openChat(width);
    await openCard(page);
    assert.deepEqual(await page.evaluate(measurePage), { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `ficha-${width}.png`) });
    if (SHOTS) {
      await page.getByRole('button', { name: 'Borrar nota' }).last().scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(SHOTS, `notas-${width}.png`) });
    }
    await page.context().close();
  });
}
