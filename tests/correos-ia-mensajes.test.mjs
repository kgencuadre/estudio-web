// Correos, Entrenar IA y Mensajes: medidor y «probar antes de guardar».
// Uso: node --test tests/correos-ia-mensajes.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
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

async function open(tab, width = 375) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${server.url}/admin?tab=${tab}`, { waitUntil: 'networkidle' });
  return page;
}
const openAllDetails = (page) => page.evaluate(() => {
  for (const item of document.querySelectorAll('main details')) item.open = true;
});

for (const tab of ['emails', 'ai', 'messages']) {
  for (const width of [360, 375, 768, 1280]) {
    test(`${tab} a ${width} px pasa el medidor`, async () => {
      const page = await open(tab, width);
      await openAllDetails(page);
      assert.deepEqual(await page.evaluate(measurePage), CLEAN);
      await page.context().close();
    });
  }
}

test('mensajes: se ve cómo queda una plantilla antes de guardarla', async () => {
  const page = await open('messages');
  await openAllDetails(page);
  const subject = page.getByLabel(/^Asunto: /).first();
  await subject.fill('Aviso para {first_name} de {studio_name}');
  await page.getByText('Así lo recibe el cliente').first().waitFor();
  await page.getByText('Aviso para Camila de Foto Ejemplo Aurora').waitFor();
  await page.context().close();
});

test('correos: el botón de prueba manda lo escrito en pantalla', async () => {
  const page = await open('emails');
  let sent;
  await page.route('**/api/admin/emails/test', (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 400, json: { detail: 'sin envío en la prueba' } });
  });
  const sender = page.getByLabel('Correo Gmail remitente');
  if (!(await sender.isVisible())) await page.getByRole('button', { name: /Correo Remitente/ }).click();
  await sender.fill('nuevo@example.com');
  await page.getByLabel('Contraseña de aplicación Gmail').fill('abcdabcdabcdabcd');
  await page.getByRole('button', { name: 'Probar sin guardar' }).click();
  await page.getByText('sin envío en la prueba').waitFor();
  assert.equal(sent.sender_email, 'nuevo@example.com');
  await page.context().close();
});

test('entrenar IA: la prueba usa lo escrito sin guardarlo', async () => {
  const page = await open('ai');
  let sent;
  await page.route('**/api/admin/ai-test/message', (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ json: { reply: 'Respuesta inventada', using_fallback: false } });
  });
  await openAllDetails(page);
  await page.getByLabel(/Personalidad y forma de escribir/).fill('Habla como un marinero');
  await page.getByPlaceholder('Escribe un mensaje de prueba...').fill('Hola');
  await page.getByRole('button', { name: 'Enviar mensaje de prueba' }).click();
  await page.getByText('Respuesta inventada').waitFor();
  assert.equal(sent.draft.personality, 'Habla como un marinero');
  await page.context().close();
});
