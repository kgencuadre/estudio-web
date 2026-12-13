// Teclado y lector de pantalla: el foco sigue a lo que cambia y los errores se anuncian.
// Uso: node --test tests/foco.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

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

async function open(path, width = 1280) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}${path}`, { waitUntil: 'networkidle' });
  return page;
}
const focused = (page) => page.evaluate(() => {
  const element = document.activeElement;
  return `${element.tagName} ${element.getAttribute('aria-label') ?? element.textContent.trim()}`;
});

test('en la reserva el foco pasa al título de cada paso y a la confirmación', async () => {
  const page = await open('/');
  const booking = page.locator('#reservar');
  const press = async (name) => {
    await booking.getByRole('button', { name }).focus();
    await page.keyboard.press('Enter');
  };
  assert.match(await focused(page), /^BODY/, 'al cargar no se mueve el foco');
  await press('Continuar');
  assert.match(await focused(page), /^H3 .*Elige día y hora/);
  await press('Atrás');
  assert.match(await focused(page), /^H3 .*Elige el servicio/);
  await press('Continuar');
  await press('Aún no sé la fecha');
  assert.match(await focused(page), /^H3 .*Tus datos/);
  await booking.getByLabel('Nombre completo').fill('Foco');
  await booking.getByLabel('Teléfono').fill('+56 9 7777 8888');
  await press('Enviar solicitud');
  await booking.getByRole('status').waitFor();
  assert.match(await focused(page), /^DIV/);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('role')), 'status');
  await press('Hacer otra reserva');
  assert.match(await focused(page), /^H3 /);
  await page.close();
});

test('el chat recibe el foco al abrir y lo devuelve a la burbuja al cerrar', async () => {
  const page = await open('/');
  const bubble = page.locator('[data-chat-bubble]');
  await bubble.focus();
  await page.keyboard.press('Enter');
  assert.equal(await focused(page), 'INPUT Escribe tu mensaje');
  await page.keyboard.press('Escape');
  await bubble.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.hasAttribute('data-chat-bubble')), true);
  await page.close();
});

test('en el celular el tabulador no se sale del chat abierto', async () => {
  const page = await open('/', 375);
  await page.locator('[data-chat-bubble]').click();
  for (let presses = 0; presses < 12; presses += 1) {
    await page.keyboard.press(presses < 6 ? 'Tab' : 'Shift+Tab');
    assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest('[data-chat]'))), true);
  }
  await page.close();
});

test('un PIN equivocado se anuncia', async () => {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${server.token}` };
  const galleries = await (await fetch(`${server.url}/api/admin/galleries`, { headers })).json();
  const gallery = galleries.find((item) => item.slug === 'galeria-de-ejemplo');
  const saved = await fetch(`${server.url}/api/admin/galleries/${gallery.id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ access_pin: '2468' }),
  });
  assert.equal(saved.status, 200, await saved.text());
  const page = await open('/galeria/galeria-de-ejemplo');
  await page.getByRole('button', { name: 'Abrir galería' }).click();
  await page.getByRole('alert').filter({ hasText: 'Escribe el PIN.' }).waitFor();
  await page.close();
});

test('en el panel, con una marca oscura el foco y los bordes se siguen viendo', async () => {
  const saved = await fetch(`${server.url}/api/admin/site-settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${server.token}` },
    body: JSON.stringify({ brand_color: '#1e3a8a' }),
  });
  assert.equal(saved.status, 200, await saved.text());
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  await page.goto(`${server.url}/admin`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--ui-brand') !== '');
  const colors = await page.evaluate(() => {
    const probe = document.createElement('input');
    probe.className = 'border accent-amber-400 border-amber-400';
    document.body.append(probe);
    const style = getComputedStyle(probe);
    const brandText = document.documentElement.style.getPropertyValue('--ui-brand-text');
    probe.style.color = brandText;
    return { accent: style.accentColor, border: style.borderTopColor, expected: style.color };
  });
  assert.equal(colors.border, colors.expected);
  assert.equal(colors.accent, colors.expected);
  await context.close();
});
