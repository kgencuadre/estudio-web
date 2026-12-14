// P072: ficha de servicio, horas libres, cita, pedido y cobro sin salir del chat.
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
let shop;
let shopChat;

const api = async (route, from = server) => (await fetch(`${from.url}${route}`, { headers: { Authorization: `Bearer ${from.token}` } })).json();
const sample = async (from) => (await api('/api/admin/conversations', from)).find((c) => c.session_key === 'ejemplo-web');

before(async () => {
  server = await startSampleServer(ROOT);
  // Fotografía agenda pero no toma pedidos; la tienda, al revés.
  shop = await startSampleServer(ROOT, ['--rubro', 'tienda']);
  browser = await launchBrowser();
  chat = await sample(server);
  shopChat = await sample(shop);
});

after(async () => {
  await browser?.close();
  await server?.stop();
  await shop?.stop();
});

async function openPanel(width, from = server, id = chat.id) {
  const context = await browser.newContext({ viewport: { width, height: 780 } });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), from.token);
  const page = await context.newPage();
  await page.goto(`${from.url}/admin?tab=chats&conversation=${id}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Vender desde el chat' }).click();
  await page.locator('[data-vender] select[name="servicio"] option').first().waitFor({ state: 'attached' });
  return page;
}

const panel = (page) => page.locator('[data-vender]');
const tab = (page, id) => panel(page).locator(`[data-tab="${id}"]`).click();
const box = (page) => page.getByRole('textbox', { name: 'Mensaje', exact: true });
const shot = (page, name) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${name}.png`) });

async function assertClean(page, label) {
  assert.deepEqual(await page.evaluate(measurePage), { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] }, label);
}

test('la ficha y las horas libres quedan escritas, sin enviarse solas', async () => {
  const page = await openPanel(375);
  const name = (await panel(page).locator('select[name="servicio"] option:checked').innerText()).split(' · ')[0];
  await panel(page).getByRole('button', { name: 'Escribir ficha' }).click();
  assert.ok((await box(page).inputValue()).startsWith(name));
  await page.getByRole('button', { name: 'Vender desde el chat' }).click();
  await tab(page, 'horas');
  await panel(page).getByRole('button', { name: 'Escribir horas libres' }).click();
  assert.match(await box(page).inputValue(), /\d{2}:\d{2}/);
  await page.context().close();
});

test('la cita creada desde el chat aparece en la agenda', async () => {
  const page = await openPanel(375);
  await tab(page, 'agendar');
  const add = panel(page).getByRole('button', { name: /^Añadir a/ });
  if (await add.count()) await add.click();
  const title = (await panel(page).locator('select[name="servicio"] option:checked').innerText()).split(' · ')[0];
  await panel(page).getByRole('button', { name: 'Agendar' }).click();
  await panel(page).waitFor({ state: 'detached' });
  assert.match(await box(page).inputValue(), /\d{2}:\d{2}/);

  const client = (await api('/api/admin/conversations')).find((c) => c.id === chat.id).client_id;
  const mine = (await api('/api/admin/appointments')).filter((a) => a.client_id === client && a.title === title);
  assert.ok(mine.length, 'la cita quedó guardada');
  await page.goto(`${server.url}/admin?tab=agenda`, { waitUntil: 'networkidle' });
  await page.locator('select:has(option[value="today"])').selectOption('all');
  await page.getByText(title).first().waitFor();
  await shot(page, 'agenda-375');
  await page.context().close();
});

test('pedido y cobro quedan en la cuenta', async () => {
  const page = await openPanel(375, shop, shopChat.id);
  assert.equal(await panel(page).locator('[data-tab="agendar"]').count(), 0, 'sin agenda no hay citas');
  await tab(page, 'pedido');
  const add = panel(page).getByRole('button', { name: /^Añadir a/ });
  if (await add.count()) await add.click();
  await panel(page).getByRole('button', { name: 'Crear pedido' }).click();
  await panel(page).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Vender desde el chat' }).click();
  await tab(page, 'cobro');
  await panel(page).getByLabel('Monto').fill('1000');
  await panel(page).getByRole('button', { name: 'Registrar cobro' }).click();
  await panel(page).waitFor({ state: 'detached' });
  const client = (await sample(shop)).client_id;
  assert.ok((await api('/api/admin/orders', shop)).some((o) => o.client_id === client));
  assert.ok((await api(`/api/admin/clients/${client}/payments`, shop)).some((p) => p.amount === 1000));
  await page.context().close();
});

test('pedido y cobro se ven bien en el teléfono', async () => {
  const page = await openPanel(360, shop, shopChat.id);
  for (const name of ['pedido', 'cobro']) {
    await tab(page, name);
    await assertClean(page, `${name} 360`);
    await shot(page, `${name}-360`);
  }
  await page.context().close();
});

for (const width of [360, 375, 768, 1280]) {
  test(`el panel de venta se ve bien (${width})`, async () => {
    const page = await openPanel(width);
    for (const name of ['ficha', 'horas', 'agendar', 'cobro']) {
      await tab(page, name);
      await assertClean(page, `${name} ${width}`);
      await shot(page, `${name}-${width}`);
    }
    await page.context().close();
  });
}
