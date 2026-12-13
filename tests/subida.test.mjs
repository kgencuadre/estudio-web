// Galerías desde el celular: subida que se reanuda, compartir por WhatsApp y medidor.
// Uso: node --test tests/subida.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
const PHOTOS = 20;
let server;
let browser;
let jpeg;

const api = async (path, method = 'GET', body) => {
  const response = await fetch(`${server.url}${path}`, {
    method, headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  });
  return response.json();
};
const newGallery = (extra) => api('/api/admin/galleries', 'POST', extra);
const photosOf = async (id) => (await api('/api/admin/galleries')).find((g) => g.id === id).photos.length;

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  const sample = await api('/api/galleries/galeria-de-ejemplo');
  jpeg = Buffer.from(await (await fetch(`${server.url}${sample.photos[0].url}`)).arrayBuffer());
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(width = 375, tab = 'galleries') {
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.goto(`${server.url}/admin?tab=${tab}`, { waitUntil: 'networkidle' });
  return page;
}
const card = (page, title) => page.getByRole('article', { name: title });
// El teléfono llama «image.jpg» a todas: la reanudación no puede fiarse del nombre.
const files = () => Array.from({ length: PHOTOS }, () => ({ name: 'image.jpg', mimeType: 'image/jpeg', buffer: jpeg }));

/** Corta la red tras `good` fotos; una de ellas llega al servidor pero su respuesta se pierde. */
async function cutNetwork(page, good) {
  const net = { down: false, sent: 0 };
  await page.route('**/api/admin/galleries/*/photos', async (route) => {
    if (net.down) return route.abort('internetdisconnected');
    net.sent += 1;
    if (net.sent === good) {
      net.down = true;
      await route.fetch();
      return route.abort('internetdisconnected');
    }
    return route.continue();
  });
  return net;
}

test('20 fotos con la red cortada a la mitad se reanudan solas, sin repetirse', async () => {
  const gallery = await newGallery({ title: 'Corte breve' });
  const page = await open();
  const net = await cutNetwork(page, 10);
  await card(page, 'Corte breve').locator('input[type=file]:not([capture])').setInputFiles(files());
  await card(page, 'Corte breve').getByText(/Sin conexión, reintentando/).waitFor();
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  net.down = false;
  await card(page, 'Corte breve').getByText('Listo: 20 fotos subidas').waitFor();
  assert.equal(await photosOf(gallery.id), PHOTOS);
  await page.context().close();
});

test('si la red no vuelve, se puede reintentar solo lo que falta', async () => {
  const gallery = await newGallery({ title: 'Corte largo' });
  const page = await open();
  const net = await cutNetwork(page, 10);
  await card(page, 'Corte largo').locator('input[type=file]:not([capture])').setInputFiles(files());
  const retry = card(page, 'Corte largo').getByRole('button', { name: 'Reintentar' });
  await retry.waitFor();
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  net.down = false;
  await retry.click();
  await card(page, 'Corte largo').getByText(/Listo: \d+ fotos subidas/).waitFor();
  assert.equal(await photosOf(gallery.id), PHOTOS);
  await page.context().close();
});

test('hay un botón de cámara y la galería se comparte por WhatsApp con su PIN', async () => {
  const client = (await api('/api/admin/clients')).find((c) => c.phone.replace(/\D/g, '').length >= 8);
  const gallery = await newGallery({ title: 'Para compartir', access_pin: '4821', client_id: client.id });
  const page = await open();
  assert.equal(await card(page, 'Para compartir').locator('input[type=file][capture]').count(), 1);
  const href = await card(page, 'Para compartir').getByRole('link', { name: /WhatsApp/ }).getAttribute('href');
  const url = new URL(href);
  assert.equal(url.pathname, `/${client.phone.replace(/\D/g, '')}`);
  assert.match(url.searchParams.get('text'), new RegExp(`/cliente/galeria/${gallery.slug}[\\s\\S]*PIN: 4821`));
  await page.context().close();
});

test('galerías y paquetes pasan el medidor', async () => {
  for (const width of [360, 375, 768, 1280]) {
    const page = await open(width);
    await card(page, 'Corte breve').getByRole('button', { name: 'Fotos', exact: true }).click();
    assert.deepEqual(await page.evaluate(measurePage), CLEAN, `galerías a ${width}`);
    await page.goto(`${server.url}/admin?tab=packages`, { waitUntil: 'networkidle' });
    assert.deepEqual(await page.evaluate(measurePage), CLEAN, `paquetes a ${width}`);
    await page.context().close();
  }
});
