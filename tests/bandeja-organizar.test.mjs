// P068: no leídos, fijar, silenciar, archivar, bloquear, etiquetas y filtros, desde el celular y la computadora.
// Uso: node --test tests/bandeja-organizar.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
const SHOTS = process.env.CAPTURAS;
let server;
let browser;

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  if (SHOTS) await mkdir(SHOTS, { recursive: true });
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function api(path, method = 'GET', body) {
  const headers = { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' };
  const response = await fetch(`${server.url}${path}`, { method, headers, body: body && JSON.stringify(body) });
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

const chat = async (channel) => (await api('/api/admin/conversations')).find((c) => c.session_key === `ejemplo-${channel}`);
const organize = async (channel, body) => api(`/api/admin/inbox/conversations/${(await chat(channel)).id}`, 'PATCH', body);

async function openPanel(width) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1280, isMobile: width < 768, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto(`${server.url}/admin?tab=chats`, { waitUntil: 'networkidle' });
  await page.locator('[data-conversacion]').first().waitFor();
  return { context, page };
}

const row = async (page, channel) => page.locator('[data-conversacion]').filter({ hasText: (await chat(channel)).contact_name });
const badge = async (page, channel) => (await row(page, channel)).locator('[data-sin-leer]');
const filter = (page, name) => page.getByRole('button', { name: new RegExp(`^${name}( \\d+)?$`) });
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

async function menu(page, action) {
  await page.getByRole('button', { name: /^(Más acciones|Acciones del chat)/ }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

test('abrir un chat lo da por leído y marcarlo como no leído lo devuelve a la lista', async () => {
  const { context, page } = await openPanel(375);
  assert.equal(await (await badge(page, 'web')).count(), 1);
  await (await row(page, 'web')).click();
  await page.locator('[data-cabecera]').waitFor();
  await page.waitForFunction(async () => true);
  await page.getByRole('button', { name: /Volver/ }).click();
  await (await badge(page, 'web')).waitFor({ state: 'detached' });

  await (await row(page, 'web')).click();
  await menu(page, 'Marcar como no leído');
  await (await badge(page, 'web')).waitFor();
  assert.equal((await chat('web')).marked_unread, true);
  await context.close();
});

test('el filtro «No leídos» y su contador siguen a cada cambio', async () => {
  await organize('web', { unread: true });
  await organize('whatsapp', { unread: false });
  await organize('instagram', { unread: false });
  const { context, page } = await openPanel(375);
  await page.getByRole('button', { name: 'No leídos 1', exact: true }).click();
  assert.equal(await page.locator('[data-conversacion]').count(), 1);
  await organize('web', { unread: false });
  await page.getByRole('button', { name: 'No leídos', exact: true }).waitFor();
  assert.equal(await page.locator('[data-conversacion]').count(), 0);
  await context.close();
});

test('fijar sube el chat y silenciar deja la marca', async () => {
  const names = await api('/api/admin/conversations');
  const lastOne = names.at(-1);
  const channel = lastOne.session_key.replace('ejemplo-', '');
  const { context, page } = await openPanel(1280);
  await (await row(page, channel)).click();
  await menu(page, 'Fijar arriba');
  await (await row(page, channel)).getByRole('img', { name: 'Fijado' }).waitFor();
  assert.match(await page.locator('[data-conversacion]').first().innerText(), new RegExp(lastOne.contact_name));
  await menu(page, 'Silenciar avisos');
  await (await row(page, channel)).getByRole('img', { name: 'Silenciado' }).waitFor();
  await menu(page, 'Desfijar chat');
  await menu(page, 'Quitar silencio');
  await (await row(page, channel)).getByRole('img', { name: 'Silenciado' }).waitFor({ state: 'detached' });
  await context.close();
});

test('bloquear quita el cuadro de escribir y desbloquear lo devuelve', async () => {
  const { context, page } = await openPanel(375);
  await (await row(page, 'web')).click();
  await menu(page, 'Bloquear contacto');
  await page.getByText('Contacto bloqueado').waitFor();
  await shot(page, 'bloqueado-375');
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await page.getByRole('button', { name: 'Desbloquear', exact: true }).click();
  await page.getByText('Contacto bloqueado').waitFor({ state: 'detached' });
  await context.close();
});

test('la lista con marcas, contadores y etiquetas propias se ve bien en todos los anchos', async () => {
  await organize('web', { pinned: true, unread: true });
  await organize('whatsapp', { muted: true, unread: true });
  const { id } = await chat('instagram');
  await api(`/api/admin/conversations/${id}/labels`, 'PATCH', { labels: ['Boda 2027', 'VIP'] });
  for (const width of [360, 375, 768, 1280]) {
    const { context, page } = await openPanel(width);
    await shot(page, `lista-${width}`);
    assert.deepEqual(await page.evaluate(measurePage), CLEAN, `lista a ${width}`);
    if (width === 360) {
      await (await row(page, 'web')).click();
      await page.getByRole('button', { name: /^(Más acciones|Acciones del chat)/ }).click();
      await page.getByRole('menu').waitFor();
      await shot(page, 'menu-360');
      assert.deepEqual(await page.evaluate(measurePage), CLEAN, 'menú a 360');
    }
    await context.close();
  }
});

test('en la computadora el menú lateral cuenta los chats sin leer, sin los silenciados', async () => {
  await organize('web', { unread: true });
  await organize('whatsapp', { muted: true, unread: true });
  await organize('instagram', { unread: false });
  const { context, page } = await openPanel(1280);
  const link = page.getByRole('button', { name: /^Bandeja/ });
  await link.filter({ hasText: '1' }).waitFor();
  await shot(page, 'contador-1280');
  await organize('web', { unread: false });
  await page.getByRole('button', { name: 'Bandeja', exact: true }).waitFor();
  await context.close();
});
