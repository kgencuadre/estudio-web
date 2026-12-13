// Portada en un navegador real, con y sin contenido. Necesita frontend/dist al día.
// Uso: node --test tests/portada.test.mjs   (CAPTURAS=carpeta para guardar imágenes)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const WIDTHS = [360, 375, 768, 1280];
const SECTIONS = ['como-funciona', 'paquetes', 'portafolio', 'opiniones', 'blog', 'preguntas', 'reservar'];
const CONTENT = {
  process_items: [{ title: 'Conversamos', description: 'Nos cuentas qué necesitas.' }, { title: 'Sesión', description: 'Hacemos las fotos.' }],
  testimonials: [{ author: 'Ana Ejemplo', text: 'Fotos preciosas y trato muy amable.' }, { author: 'Luis Ejemplo', text: 'Entregaron antes de lo prometido.' }],
  faq_items: [{ question: '¿Cuánto tarda la entrega?', answer: 'Una semana.' }],
};
let server;
let browser;
let page;

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  const saved = await fetch(`${server.url}/api/admin/site-settings`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${server.token}` }, body: JSON.stringify(CONTENT),
  });
  assert.equal(saved.status, 200, await saved.text());
  browser = await launchBrowser();
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(width, { empty = false } = {}) {
  await page?.close();
  page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  if (empty) {
    await page.route('**/api/blog', (route) => route.fulfill({ json: [] }));
    await page.route('**/api/studio', async (route) => {
      const data = await (await route.fetch()).json();
      const content = { ...data.content, process_items: [], testimonials: [], faq_items: [], hero_photo_url: '', hero_photo_id: null };
      await route.fulfill({ json: { ...data, packages: [], portfolio: [], content } });
    });
  }
  await page.goto(`${server.url}/`, { waitUntil: 'networkidle' });
}
const present = () => page.evaluate((ids) => ids.filter((id) => document.getElementById(id)), SECTIONS);
const shot = async (name) => {
  if (!process.env.CAPTURAS) return;
  // Las fotos diferidas solo cargan al pasar por ellas.
  for (let y = 0; y < await page.evaluate(() => document.body.scrollHeight); y += 600) await page.mouse.wheel(0, 600);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(process.env.CAPTURAS, `${name}.png`), fullPage: true });
};
const measure = async (width) => {
  const result = await page.evaluate(measurePage);
  for (const [name, list] of Object.entries(result)) assert.deepEqual(list, [], `${name} a ${width}`);
};

test('con contenido muestra todas las secciones y cabe en los cuatro anchos', async () => {
  for (const width of WIDTHS) {
    await open(width);
    assert.deepEqual(await present(), SECTIONS.filter((id) => id !== 'blog'), `secciones a ${width}`);
    assert.ok(await page.getByText('Ana Ejemplo').isVisible());
    assert.ok(await page.getByRole('link', { name: 'Reservar', exact: false }).first().isVisible());
    await measure(width);
    await shot(`con-${width}`);
  }
});

test('sin contenido oculta las secciones vacías y sus enlaces', async () => {
  for (const width of WIDTHS) {
    await open(width, { empty: true });
    assert.deepEqual(await present(), ['reservar'], `secciones a ${width}`);
    assert.equal(await page.locator('a[href$="#portafolio"], a[href$="#paquetes"]').count(), 0);
    await measure(width);
    await shot(`sin-${width}`);
  }
});

test('el visor de fotos se abre, pasa de foto y se cierra con Escape', async () => {
  await open(1280);
  await page.locator('#portafolio button').first().click();
  const viewer = page.getByRole('dialog', { name: 'Visor de fotografía del portafolio' });
  const first = await viewer.locator('img').getAttribute('src');
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await viewer.locator('img').getAttribute('src'), first);
  await shot('visor');
  await page.keyboard.press('Escape');
  assert.equal(await viewer.isVisible(), false);
});

test('elegir un paquete lleva a elegir día con ese paquete puesto', async () => {
  await open(375);
  await page.locator('#paquetes a').first().click();
  assert.match(await page.locator('#reservar [data-resumen]').innerText(), /5 Fotografías/);
});

test('las opiniones se añaden desde el panel y salen en la portada', async () => {
  await page?.close();
  page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(5000);
  await page.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  await page.goto(`${server.url}/admin?tab=website`, { waitUntil: 'networkidle' });

  // El editor vive en un apartado plegado: se abre como lo haría el dueño.
  const section = page.locator('details', { has: page.locator('button', { hasText: 'Añadir opinión' }) }).last();
  await section.locator('summary').first().click();
  await page.getByRole('button', { name: 'Añadir opinión' }).click();
  await page.getByLabel('Nombre del cliente').last().fill('Eva Ejemplo');
  await page.getByLabel('Opinión', { exact: true }).last().fill('Volveré sin dudarlo.');
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/admin/site-settings') && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Añadir opinión' }).evaluate((button) => button.closest('form').requestSubmit());

  assert.equal((await saved).status(), 200);
  await page.goto(`${server.url}/`, { waitUntil: 'networkidle' });
  assert.ok(await page.locator('#opiniones').getByText('Eva Ejemplo').isVisible());
});
