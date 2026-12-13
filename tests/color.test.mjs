// El color de marca elegido en «Web» llega a la web, a la galería, a clientes y al panel.
// Uso: node --test tests/color.test.mjs   (CAPTURAS=carpeta para guardar imágenes)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const BRAND = '#1d4ed8';
const BRAND_RGB = 'rgb(29, 78, 216)';
let server;
let browser;
let context;

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  const saved = await fetch(`${server.url}/api/admin/site-settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${server.token}` },
    body: JSON.stringify({ brand_color: BRAND }),
  });
  assert.equal(saved.status, 200, await saved.text());
  browser = await launchBrowser();
  context = await browser.newContext({ viewport: { width: 375, height: 800 }, reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(path, name) {
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}${path}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--ui-brand') !== '');
  // Sin transiciones: si no, se puede medir un botón a medio cambiar de color.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
  if (process.env.CAPTURAS) await page.screenshot({ path: join(process.env.CAPTURAS, `color-${name}.png`) });
  return page;
}

// Fondos y letras visibles que siguen en ámbar pese a haber elegido otro color.
const amberLeft = (page) => page.evaluate(() => {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const isAmber = (color) => {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = color;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b, alpha] = probe.getImageData(0, 0, 1, 1).data;
    return alpha > 60 && r > 180 && g > 110 && g < 220 && b < 90;
  };
  return [...document.querySelectorAll('body *')]
    // Las muestras de color de las etiquetas llevan el suyo puesto a propósito.
    .filter((element) => element.getClientRects().length && !element.style.backgroundColor)
    .filter((element) => { const style = getComputedStyle(element); return isAmber(style.backgroundColor) || isAmber(style.color); })
    .map((element) => `${element.tagName} ${element.getAttribute('class')}`)
    .slice(0, 8);
});

for (const [path, name] of [['/', 'portada'], ['/cliente', 'clientes'], ['/galeria/galeria-de-ejemplo', 'galeria'], ['/admin', 'panel'], ['/admin-chat', 'bandeja']]) {
  test(`${name} usa el color de marca`, async () => {
    const page = await open(path, name);
    const brand = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ui-brand').trim());
    assert.equal(brand, BRAND);
    assert.deepEqual(await amberLeft(page), []);
    await page.close();
  });
}

const TABS = ['clients', 'agenda', 'galleries', 'bookings', 'packages', 'chats', 'emails', 'messages', 'automations', 'ai', 'settings', 'website'];

test('ninguna pestaña del panel se queda en ámbar', async () => {
  const left = {};
  for (const tab of TABS) {
    const page = await open(`/admin?tab=${tab}`, `panel-${tab}`);
    const found = await amberLeft(page);
    if (found.length) left[tab] = found;
    await page.close();
  }
  assert.deepEqual(left, {});
});

test('en el panel, lo que era ámbar pasa a ser el color elegido y se lee', async () => {
  const page = await open('/admin', 'panel');
  const style = await page.evaluate(() => {
    const probe = document.createElement('button');
    probe.className = 'bg-amber-400 text-zinc-950';
    document.body.append(probe);
    const { backgroundColor, color } = getComputedStyle(probe);
    return { backgroundColor, color };
  });
  assert.deepEqual(style, { backgroundColor: BRAND_RGB, color: 'rgb(255, 255, 255)' });
  await page.close();
});
