// Burbuja de chat en un navegador real. Necesita frontend/dist al día.
// Uso: node --test tests/chat.test.mjs   (CAPTURAS=carpeta para guardar imágenes)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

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

async function open(width, path = '/') {
  await page?.close();
  page = await browser.newPage({ viewport: { width, height: 740 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}${path}`, { waitUntil: 'networkidle' });
}
const bubble = () => page.getByRole('button', { name: 'Asistente de Paquetes' });
const panel = () => page.locator('[data-chat]');
const shot = async (name, width) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: join(process.env.CAPTURAS, `${name}-${width}.png`) });
};
const clean = async (name, width) => {
  const result = await page.evaluate(measurePage);
  for (const [kind, list] of Object.entries(result)) assert.deepEqual(list, [], `${kind} en ${name} a ${width}`);
};

test('la burbuja es pequeña y se esconde sobre el formulario de reserva', async () => {
  for (const width of [360, 375, 768, 1280]) {
    await open(width);
    const box = await bubble().boundingBox();
    assert.ok(box.width >= 44 && box.width <= 64 && box.height <= 64, `burbuja ${box.width}x${box.height}`);
    await page.locator('#reservar [data-no-floating]').evaluate((card) => card.scrollIntoView({ block: 'end' }));
    await bubble().waitFor({ state: 'hidden' });
    assert.equal(await page.getByRole('link', { name: 'Contactar por WhatsApp' }).count(), 0);
    await shot('reserva-sin-burbuja', width);
  }
});

test('en el celular el chat ocupa la pantalla y el campo sigue visible con teclado', async () => {
  for (const width of [360, 375]) {
    await open(width);
    await bubble().click();
    assert.deepEqual(await panel().boundingBox(), { x: 0, y: 0, width, height: 740 });
    await clean('chat', width);
    await shot('chat-abierto', width);

    await page.getByLabel('Escribe tu mensaje').focus();
    await page.setViewportSize({ width, height: 380 }); // lo que queda con el teclado abierto
    await page.waitForFunction(() => document.querySelector('[data-chat]').getBoundingClientRect().height === 380);
    const field = await page.getByLabel('Escribe tu mensaje').boundingBox();
    assert.ok(field.y >= 0 && field.y + field.height <= 380, 'el campo queda a la vista');
    assert.equal((await panel().boundingBox()).height, 380);
    await shot('chat-con-teclado', width);
  }
});

test('en pantallas anchas es una ventana y se cierra con Escape', async () => {
  await open(1280);
  await bubble().click();
  const box = await panel().boundingBox();
  assert.ok(box.width <= 420 && box.height <= 600);
  await clean('chat', 1280);
  await shot('chat-abierto', 1280);
  await page.keyboard.press('Escape');
  await panel().waitFor({ state: 'detached' });
});

test('el mensaje que falla queda a la vista y se puede reintentar', async () => {
  await open(375);
  await page.route('**/api/chat', (route) => route.abort());
  await bubble().click();
  await page.getByLabel('Escribe tu mensaje').fill('¿Qué precios tienen?');
  await page.getByRole('button', { name: 'Enviar mensaje' }).click();
  await page.getByRole('alert').waitFor();
  await page.waitForTimeout(3500); // un ciclo de actualización no debe borrarlo
  assert.ok(await panel().getByText('¿Qué precios tienen?').isVisible());
  await shot('chat-fallo', 375);
  await page.unroute('**/api/chat');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.getByRole('alert').waitFor({ state: 'detached' });
});

test('la foto enviada se ve mientras sube y después', async () => {
  await open(375);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/api/chat/*/image', async (route) => { await held; await route.continue(); });
  await bubble().click();
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 240, height: 160 } }); // foto de prueba
  await panel().locator('input[type=file]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png });
  await panel().getByText('Enviando foto…').waitFor();
  release();
  await panel().getByText('Enviando foto…').waitFor({ state: 'detached' });
  await panel().getByRole('img', { name: 'Imagen compartida' }).waitFor();
  assert.equal(await page.getByRole('alert').count(), 0);
  await shot('chat-foto', 375);
});

test('la página de chat no lleva marca de fábrica y se mide limpia', async () => {
  for (const width of [375, 1280]) {
    await open(width, '/chat');
    assert.equal(await page.getByText(/KG\.Encuadre/).count(), 0);
    await clean('pagina-chat', width);
    await shot('pagina-chat', width);
  }
});

test('un archivo que no es imagen avisa en español', async () => {
  await open(375);
  await bubble().click();
  await panel().locator('input[type=file]').setInputFiles({ name: 'roto.png', mimeType: 'image/png', buffer: Buffer.from('no soy una foto') });
  await page.getByRole('alert').getByText('No se pudo leer la imagen', { exact: false }).waitFor();
});
