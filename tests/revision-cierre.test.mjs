// Fallos hallados en la revisión de cierre 0.3.
// Uso: node --test tests/revision-cierre.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

let server;
let browser;

const api = async (path, method = 'GET', body) => {
  const response = await fetch(`${server.url}${path}`, {
    method, headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  });
  return response.json();
};
const webChat = async (name) => {
  const { session_id } = await api('/api/chat/session', 'POST', {});
  await api('/api/chat', 'POST', { session_id, name, message: `Hola, soy ${name}` });
};

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  await webChat('Ana');
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(tab, width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(`${server.url}/admin?tab=${tab}`, { waitUntil: 'networkidle' });
  return page;
}

test('la respuesta va al chat que se estaba viendo aunque llegue otro mensaje', async () => {
  const page = await open('chats');
  const [first] = await api('/api/admin/conversations');
  const box = page.getByPlaceholder('Escribe una respuesta manual en el chat...');
  await box.fill('Para Ana');
  await webChat('Luis');
  await page.locator('[data-conversacion]').filter({ hasText: 'Luis' }).waitFor();
  const request = page.waitForRequest((r) => r.method() === 'POST' && /conversations\/\d+\/reply$/.test(r.url()));
  await box.press('Enter');
  assert.ok((await request).url().endsWith(`/conversations/${first.id}/reply`));
  await page.context().close();
});

test('el borrador no pasa a otra conversación', async () => {
  const page = await open('chats');
  const box = page.getByPlaceholder('Escribe una respuesta manual en el chat...');
  await box.fill('Solo para este chat');
  await page.locator('[data-conversacion]').nth(1).click();
  assert.equal(await box.inputValue(), '');
  await page.context().close();
});

test('cada chat de la lista se abre con el teclado', async () => {
  const page = await open('chats');
  const row = page.locator('[data-conversacion]').nth(1);
  await row.locator('button[data-abrir]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await row.locator('button[data-abrir]').getAttribute('aria-current'), 'true');
  await page.context().close();
});

test('guardar la web no borra el horario cambiado después de abrirla', async () => {
  const page = await open('website');
  await api('/api/admin/site-settings', 'PUT', { booking_blocked_dates: '2030-01-05' });
  await page.getByLabel('Título de portada').fill('Título nuevo');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.getByText('Tienes cambios sin guardar').waitFor({ state: 'detached' });
  assert.equal((await api('/api/admin/site-settings')).booking_blocked_dates, '2030-01-05');
  await page.context().close();
});

test('probar la IA no deshace lo escrito mientras responde', async () => {
  const page = await open('ai');
  let release;
  const held = new Promise((done) => { release = done; });
  await page.route('**/api/admin/ai-test/message', async (route) => { await held; await route.continue(); });
  for (const summary of await page.locator('details:not([open]) > summary').all()) if (await summary.isVisible()) await summary.click();
  await page.getByPlaceholder('Escribe un mensaje de prueba...').fill('Hola');
  await page.getByPlaceholder('Escribe un mensaje de prueba...').press('Enter');
  const area = page.locator('textarea:visible').first();
  await area.fill('Escrito durante la prueba');
  const done = page.waitForResponse((r) => r.url().endsWith('/api/admin/ai-config'));
  release();
  await done;
  await page.waitForTimeout(500);
  assert.equal(await area.inputValue(), 'Escrito durante la prueba');
  await page.context().close();
});

test('el botón atrás no pierde el texto sin guardar de la web', async () => {
  // Navegando dentro del panel: un goto recargaría la página entera.
  const page = await open('dashboard');
  await page.getByRole('button', { name: 'Web principal' }).first().click();
  await page.getByLabel('Título de portada').fill('Sin guardar');
  await page.goBack();
  await page.goForward();
  assert.equal(await page.getByLabel('Título de portada').inputValue(), 'Sin guardar');
  await page.context().close();
});

test('las ventanas tienen fondo y el menú del celular va pegado a la izquierda', async () => {
  const page = await open('agenda', 375);
  const fondo = (dialog) => dialog.evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.getByRole('button', { name: 'Bloqueo personal' }).click();
  assert.notEqual(await fondo(page.getByRole('dialog', { name: /Sesión/ })), 'rgba(0, 0, 0, 0)');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Más', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Menú' });
  assert.notEqual(await fondo(menu), 'rgba(0, 0, 0, 0)');
  assert.equal((await menu.boundingBox()).x, 0);
  await page.context().close();
});
