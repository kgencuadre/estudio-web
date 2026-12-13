// Navegación del panel: barra inferior en celular, botón atrás y recarga.
// Uso: node --test tests/navegacion.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const PHONE = { width: 375, height: 800 };
const DESKTOP = { width: 1280, height: 800 };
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

async function open(path, viewport = PHONE) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}${path}`, { waitUntil: 'networkidle' });
  return page;
}

const bar = (page) => page.getByRole('navigation', { name: 'Navegación principal' });
const tap = (page, name) => bar(page).getByRole('button', { name, exact: true }).click();
const title = (page, name) => page.getByRole('heading', { level: 1, name }).waitFor();
const param = (page, key) => new URL(page.url()).searchParams.get(key);

test('celular: barra inferior con cinco accesos; computador: menú lateral', async () => {
  const phone = await open('/admin');
  assert.deepEqual(await bar(phone).getByRole('button').allInnerTexts(), ['Inicio', 'Chats', 'Agenda', 'Clientes', 'Más']);
  const box = await bar(phone).boundingBox();
  assert.ok(Math.abs(box.y + box.height - PHONE.height) <= 1, `la barra no está abajo: ${box.y + box.height}`);
  await phone.context().close();

  const desktop = await open('/admin', DESKTOP);
  await title(desktop, 'Dashboard');
  assert.equal(await bar(desktop).isVisible(), false);
  assert.equal(await desktop.getByRole('navigation', { name: 'Secciones del panel de administración' }).isVisible(), true);
  await desktop.context().close();
});

test('atrás vuelve a la pantalla anterior y adelante regresa', async () => {
  const page = await open('/admin');
  await tap(page, 'Agenda');
  await title(page, 'Agenda de Sesiones');
  await tap(page, 'Clientes');
  await title(page, 'Clientes & CRM');
  assert.equal(param(page, 'tab'), 'clients');
  await page.goBack();
  await title(page, 'Agenda de Sesiones');
  await page.goBack();
  await title(page, 'Dashboard');
  await page.goForward();
  await title(page, 'Agenda de Sesiones');
  await page.context().close();
});

test('recargar mantiene la pantalla, también las que están en «Más»', async () => {
  const page = await open('/admin');
  await tap(page, 'Más');
  await page.getByRole('navigation', { name: 'Secciones del panel de administración' }).getByRole('button', { name: 'Paquetes' }).click();
  await title(page, 'Paquetes y Precios');
  await page.reload({ waitUntil: 'networkidle' });
  await title(page, 'Paquetes y Precios');
  assert.equal(param(page, 'tab'), 'packages');
  await page.context().close();
});

test('celular: un chat abierto es una pantalla; atrás vuelve a la lista', async () => {
  const page = await open('/admin?tab=chats');
  const search = page.getByPlaceholder(/Buscar/);
  await page.locator('aside .cursor-pointer').first().click();
  await page.waitForFunction(() => new URLSearchParams(location.search).has('conversation'));
  assert.equal(await bar(page).isVisible(), false, 'la barra tapa el chat');
  await page.reload({ waitUntil: 'networkidle' });
  assert.ok(param(page, 'conversation'));
  assert.equal(await search.isVisible(), false);
  await page.goBack();
  await search.waitFor();
  assert.equal(param(page, 'conversation'), null);
  assert.equal(await bar(page).isVisible(), true);
  await page.context().close();
});

test('celular: la flecha del chat vuelve a la lista, también si se llegó por un aviso', async () => {
  const page = await open('/admin?tab=chats');
  const id = await page.evaluate(async (token) => (await (await fetch('/api/admin/conversations', { headers: { Authorization: `Bearer ${token}` } })).json())[0].id, server.token);
  await page.goto(`${server.url}/admin?conversation=${id}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Volver a la lista de chats' }).click();
  await page.getByPlaceholder(/Buscar/).waitFor();
  assert.equal(param(page, 'conversation'), null);
  assert.equal(param(page, 'tab'), 'chats');
  await page.context().close();
});
