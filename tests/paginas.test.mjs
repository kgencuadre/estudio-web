// Sobre nosotros, blog y «no encontrado» en un navegador real. Necesita frontend/dist al día.
// Uso: node --test tests/paginas.test.mjs   (CAPTURAS=carpeta para guardar imágenes)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const WIDTHS = [360, 375, 768, 1280];
let server;
let browser;
let page;

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(width, path) {
  await page?.close();
  page = await browser.newPage({ viewport: { width, height: 740 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}${path}`, { waitUntil: 'networkidle' });
}
const shot = async (name, width) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: join(process.env.CAPTURAS, `${name}-${width}.png`), fullPage: true });
};
const clean = async (name, width) => {
  const result = await page.evaluate(measurePage);
  for (const [kind, list] of Object.entries(result)) assert.deepEqual(list, [], `${kind} en ${name} a ${width}`);
};
const leftEdge = async (locator) => (await locator.boundingBox()).x;

test('una dirección mal escrita muestra la página 404 con salida a inicio', async () => {
  for (const width of WIDTHS) {
    await open(width, '/g/demo');
    await page.getByRole('heading', { level: 1, name: 'No encontramos esta página' }).waitFor();
    assert.equal(await page.title(), 'Página no encontrada | Foto Ejemplo Aurora');
    await clean('404', width);
    await shot('no-encontrado', width);
  }
  await page.getByRole('link', { name: 'Volver al inicio' }).click();
  await page.locator('#reservar').waitFor();
  assert.equal(new URL(page.url()).pathname, '/');
});

test('sobre nosotros y blog se miden limpios y alineados con la cabecera', async () => {
  for (const path of ['/about', '/blog']) {
    for (const width of WIDTHS) {
      await open(width, path);
      const name = path.slice(1);
      await clean(name, width);
      const logo = await leftEdge(page.getByRole('link', { name: 'Foto Ejemplo Aurora, inicio' }));
      assert.equal(await leftEdge(page.getByRole('heading', { level: 1 })), logo, `título alineado en ${name} a ${width}`);
      await shot(name, width);
    }
  }
});

test('una entrada del blog se lee y una que no existe ofrece volver', async () => {
  const post = { id: 1, title: 'Cómo preparar tu sesión', slug: 'preparar', category: 'Consejos', excerpt: 'Ropa, hora y luz.', body: 'Primer párrafo.\n\nSegundo párrafo.', cover_image_url: '', updated_at: '2026-01-05T10:00:00' };
  for (const width of [375, 1280]) {
    await open(width, '/blog');
    await page.route('**/api/blog', (route) => route.fulfill({ json: [post] }));
    await page.route('**/api/blog/preparar', (route) => route.fulfill({ json: post }));
    await page.reload({ waitUntil: 'networkidle' });
    await clean('blog-lista', width);
    await shot('blog-lista', width);
    await page.getByRole('link', { name: 'Cómo preparar tu sesión' }).click();
    await page.getByRole('heading', { level: 1, name: post.title }).waitFor();
    await clean('entrada', width);
    await shot('entrada', width);
  }
  await open(375, '/blog/no-existe');
  await page.getByRole('alert').waitFor();
  await page.getByRole('link', { name: 'Volver al blog' }).click();
  await page.getByRole('heading', { level: 1, name: 'Blog' }).waitFor();
});
