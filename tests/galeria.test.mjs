// Galería del cliente en un navegador real, con 300 fotos. Necesita frontend/dist al día.
// Uso: node --test tests/galeria.test.mjs   (CAPTURAS=carpeta para guardar imágenes)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const PHOTOS = 300;
const BATCH = 50;
const FIRST_SCREEN_MS = 2000;

let server;
let browser;
let page;
let path;

async function api(url, options = {}) {
  const headers = { Authorization: `Bearer ${server.token}`, ...options.headers };
  const response = await fetch(`${server.url}${url}`, { ...options, headers });
  assert.ok(response.ok, `${url} → ${response.status}`);
  return response;
}

async function seedBigGallery() {
  const sample = await (await api('/api/galleries/galeria-de-ejemplo')).json();
  const source = sample.photos[0].url;
  const bytes = await (await api(source)).arrayBuffer();
  const gallery = await (await api('/api/admin/galleries', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Boda de 300 fotos' }),
  })).json();
  for (let start = 0; start < PHOTOS; start += BATCH) {
    const form = new FormData();
    for (let i = start; i < start + BATCH; i += 1) {
      form.append('files', new Blob([bytes], { type: 'image/jpeg' }), `foto-${String(i + 1).padStart(3, '0')}.jpg`);
    }
    await api(`/api/admin/galleries/${gallery.id}/photos`, { method: 'POST', body: form });
  }
  return `/cliente/galeria/${gallery.slug}`;
}

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  path = await seedBigGallery();
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(width, options = {}) {
  await page?.context().close();
  const context = await browser.newContext({ viewport: { width, height: 740 }, reducedMotion: 'reduce', ...options });
  page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}${path}`);
  await page.getByRole('heading', { level: 1 }).waitFor();
}
const firstScreenLoaded = () => page.waitForFunction(() => {
  const visible = [...document.querySelectorAll('main img, [data-cover] img')]
    .filter((img) => img.getBoundingClientRect().top < window.innerHeight);
  return visible.length > 0 && visible.every((img) => img.complete && img.naturalWidth > 0);
});
const viewer = () => page.getByRole('dialog', { name: 'Visor de fotografía' });
const counter = () => viewer().getByText(/^\d+ \/ \d+$/);
const shot = async (name, width) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: join(process.env.CAPTURAS, `${name}-${width}.png`) });
};
const clean = async (name, width) => {
  const result = await page.evaluate(measurePage);
  for (const [kind, list] of Object.entries(result)) assert.deepEqual(list, [], `${kind} en ${name} a ${width}`);
};

async function swipe(from, to) {
  const session = await page.context().newCDPSession(page);
  const send = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
  await send('touchStart', from);
  await send('touchMove', to);
  await send('touchEnd');
}

test('con 300 fotos la primera pantalla carga en menos de 2 s y usa miniaturas', async () => {
  for (const width of [375, 1280]) {
    const start = Date.now();
    await open(width);
    await firstScreenLoaded();
    const elapsed = Date.now() - start;
    console.log(`primera pantalla a ${width}: ${elapsed} ms`);
    assert.ok(elapsed < FIRST_SCREEN_MS, `${elapsed} ms a ${width}`);
    const sources = await page.locator('main img').evaluateAll((imgs) => imgs.map((img) => img.src));
    assert.equal(sources.length, PHOTOS);
    assert.ok(sources.every((src) => src.includes('size=thumb')));
  }
});

test('se ve bien en los cuatro anchos y no lleva el nombre de otro negocio', async () => {
  for (const width of [360, 375, 768, 1280]) {
    await open(width);
    await firstScreenLoaded();
    await clean('galería', width);
    await shot('galeria', width);
    const text = await page.locator('body').innerText();
    assert.doesNotMatch(text, /KG|Encuadre/i);
    assert.match(text, /Foto Ejemplo Aurora/i);
    await page.getByRole('heading', { name: 'Todas las fotografías' }).scrollIntoViewIfNeeded();
    await firstScreenLoaded();
    await shot('rejilla', width);
    await page.getByRole('button', { name: /^Abrir foto 1:/ }).click();
    await clean('visor', width);
    await shot('visor', width);
  }
});

test('en el visor se pasa de foto deslizando y se cierra deslizando hacia abajo', async () => {
  await open(375, { hasTouch: true, isMobile: true });
  await page.getByRole('button', { name: /^Abrir foto 1:/ }).click();
  assert.equal(await counter().innerText(), `1 / ${PHOTOS}`);
  await swipe({ x: 300, y: 350 }, { x: 80, y: 360 });
  assert.equal(await counter().innerText(), `2 / ${PHOTOS}`);
  await swipe({ x: 80, y: 350 }, { x: 300, y: 340 });
  assert.equal(await counter().innerText(), `1 / ${PHOTOS}`);
  await swipe({ x: 190, y: 250 }, { x: 195, y: 500 });
  await viewer().waitFor({ state: 'hidden' });
});

test('las flechas y Escape funcionan y el foco vuelve a la foto', async () => {
  await open(1280);
  const first = page.getByRole('button', { name: /^Abrir foto 1:/ });
  await first.click();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await counter().innerText(), `${PHOTOS} / ${PHOTOS}`);
  await page.keyboard.press('Escape');
  await viewer().waitFor({ state: 'hidden' });
  assert.ok(await first.evaluate((button) => button === document.activeElement));
});

test('favoritas, nota, compartir y descargas', async () => {
  await open(375);
  await page.getByRole('button', { name: /^Agregar .* a favoritas$/ }).first().click();
  await page.getByRole('button', { name: 'Favoritas (1)' }).click();
  assert.equal(await page.locator('main img').count(), 1);
  await page.getByRole('button', { name: /^Escribir nota para/ }).click();
  await page.getByRole('textbox', { name: 'Nota de retoque' }).fill('Aclarar el fondo');
  await clean('nota', 375);
  await page.getByRole('button', { name: 'Guardar nota' }).click();
  await page.getByRole('button', { name: 'Compartir', exact: true }).click();
  const mail = await page.getByRole('link', { name: 'Preparar correo' }).getAttribute('href');
  assert.match(decodeURIComponent(mail), /Aclarar el fondo/);
  assert.ok(await page.getByRole('heading', { name: 'Tu selección · 1 foto', exact: true }).isVisible());
  await clean('compartir', 375);
  await shot('compartir', 375);
  await page.getByRole('button', { name: 'Cerrar' }).click();
  const single = await page.getByRole('link', { name: /^Descargar foto/ }).first().getAttribute('href');
  assert.equal((await fetch(`${server.url}${single}`)).status, 200);
  assert.ok(await page.getByRole('link', { name: 'Descargar todas (ZIP)' }).isVisible());
});
