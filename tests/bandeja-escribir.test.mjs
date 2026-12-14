// P066: escribir como en WhatsApp (varias líneas, emojis, adjuntos, audio, reintento y borradores).
// Uso: node --test tests/bandeja-escribir.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
const AUDIO = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64)]);
const PDF = Buffer.from('%PDF-1.4\n%inventado\n');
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

// Micrófono de mentira: un tono generado por el propio navegador.
function fakeMicrophone() {
  navigator.mediaDevices.getUserMedia = async () => {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const output = audio.createMediaStreamDestination();
    tone.connect(output);
    tone.start();
    return output.stream;
  };
}

// La lista se reordena con cada envío: cada chat de muestra se busca por su canal.
async function row(page, channel) {
  const headers = { Authorization: `Bearer ${server.token}` };
  const conversations = await (await fetch(`${server.url}/api/admin/conversations`, { headers })).json();
  const { contact_name: name } = conversations.find((c) => c.session_key === `ejemplo-${channel}`);
  return page.locator('[data-conversacion]').filter({ hasText: name });
}

async function openThread(width, channel = 'web') {
  const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1280, isMobile: width < 768, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  await context.addInitScript(fakeMicrophone);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/admin?tab=chats`, { waitUntil: 'networkidle' });
  await (await row(page, channel)).click();
  await page.locator('[data-cabecera]').waitFor();
  return { context, page };
}

const box = (page) => page.getByRole('textbox', { name: 'Mensaje', exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const thread = (page) => page.locator('[data-hilo]');
const attach = (page, name, mimeType, buffer) => page.locator('[data-redactor] input[type=file]').setInputFiles({ name, mimeType, buffer });

test('varias líneas y emojis llegan en un solo mensaje', async () => {
  const { context, page } = await openThread(1280);
  await box(page).fill('Primera línea');
  await box(page).press('Shift+Enter');
  await box(page).pressSequentially('Segunda ');
  await button(page, 'Emojis').click();
  await button(page, '📸').click();
  assert.equal(await box(page).inputValue(), 'Primera línea\nSegunda 📸');
  await box(page).press('Enter');
  await thread(page).getByText('Primera línea\nSegunda 📸').waitFor();
  assert.equal(await box(page).inputValue(), '');
  await context.close();
});

test('en el celular Enter baja de línea y se envía con el botón', async () => {
  const { context, page } = await openThread(375);
  await box(page).fill('Arriba');
  await box(page).press('Enter');
  await box(page).pressSequentially('Abajo');
  assert.equal(await box(page).inputValue(), 'Arriba\nAbajo');
  await button(page, 'Enviar mensaje').click();
  await thread(page).getByText('Arriba\nAbajo').waitFor();
  await context.close();
});

test('se adjunta una foto con texto, un audio y un PDF', async () => {
  const { context, page } = await openThread(375);
  await attach(page, 'foto.png', 'image/png', PNG);
  await box(page).fill('Así quedó');
  await button(page, 'Enviar mensaje').click();
  await thread(page).getByText('Así quedó').waitFor();
  await thread(page).locator('img[src^="/uploads/chat/"]').waitFor();

  await attach(page, 'nota.webm', 'audio/webm', AUDIO);
  await button(page, 'Enviar mensaje').click();
  await thread(page).locator('audio[src^="/uploads/chat/"]').waitFor({ state: 'attached' });

  await attach(page, 'presupuesto.pdf', 'application/pdf', PDF);
  await button(page, 'Quitar adjunto').click();
  assert.equal(await button(page, 'Enviar mensaje').count(), 0, 'sin adjunto ni texto queda el micrófono');
  await attach(page, 'presupuesto.pdf', 'application/pdf', PDF);
  await button(page, 'Enviar mensaje').click();
  await thread(page).getByRole('link', { name: 'presupuesto.pdf' }).waitFor();
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await context.close();
});

test('se pega una imagen del portapapeles', async () => {
  const { context, page } = await openThread(1280);
  await box(page).evaluate((element, base64) => {
    const data = new DataTransfer();
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    data.items.add(new File([bytes], 'pegada.png', { type: 'image/png' }));
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, PNG.toString('base64'));
  await button(page, 'Quitar adjunto').waitFor();
  await button(page, 'Enviar mensaje').click();
  await thread(page).locator('img[src^="/uploads/chat/"]').waitFor();
  await context.close();
});

test('se graba un audio, se puede cancelar y se envía', async () => {
  const { context, page } = await openThread(375, 'instagram');
  await button(page, 'Grabar audio').click();
  await button(page, 'Cancelar grabación').click();
  await button(page, 'Grabar audio').click();
  await page.waitForTimeout(600);
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await button(page, 'Enviar audio').click();
  await thread(page).locator('audio[src^="/uploads/chat/"]').waitFor({ state: 'attached' });
  assert.equal(await thread(page).locator('audio').count(), 1);
  await context.close();
});

for (const width of [360, 375, 768, 1280]) {
  test(`un fallo queda marcado y se reintenta a ${width}`, async () => {
    const { context, page } = await openThread(width);
    const text = `Reintento ${width}`;
    await page.route(/\/reply(-file)?$/, (route) => route.abort());
    await box(page).fill(text);
    await button(page, 'Enviar mensaje').click();
    await page.getByText('No se envió').waitFor();
    await attach(page, `falla-${width}.pdf`, 'application/pdf', PDF);
    await button(page, 'Enviar mensaje').click();
    await page.getByRole('button', { name: 'Reintentar' }).nth(1).waitFor();
    await button(page, 'Emojis').click();
    assert.deepEqual(await page.evaluate(measurePage), CLEAN);

    await page.unroute(/\/reply(-file)?$/);
    await page.getByRole('button', { name: 'Reintentar' }).first().click();
    await thread(page).getByText(text).waitFor();
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await thread(page).getByRole('link', { name: `falla-${width}.pdf` }).waitFor();
    assert.equal(await page.getByText('No se envió').count(), 0);
    assert.equal(await thread(page).getByText(text).count(), 1);
    await context.close();
  });
}

test('por WhatsApp real un adjunto queda marcado, con el motivo', async () => {
  const { context, page } = await openThread(375, 'whatsapp');
  await attach(page, 'foto.png', 'image/png', PNG);
  await button(page, 'Enviar mensaje').click();
  await page.getByText('todavía').waitFor();
  await button(page, 'Descartar').click();
  await context.close();
});

test('un fallo se puede descartar', async () => {
  const { context, page } = await openThread(375);
  await page.route(/\/reply$/, (route) => route.abort());
  await box(page).fill('No lo mandes');
  await button(page, 'Enviar mensaje').click();
  await button(page, 'Descartar').click();
  assert.equal(await page.getByText('No lo mandes').count(), 0);
  await context.close();
});

test('el borrador sigue ahí al recargar y no pasa a otro chat', async () => {
  const { context, page } = await openThread(1280);
  await box(page).fill('A medio escribir');
  await page.reload({ waitUntil: 'networkidle' });
  await box(page).waitFor();
  assert.equal(await box(page).inputValue(), 'A medio escribir');
  await (await row(page, 'whatsapp')).click();
  await page.locator('[data-cabecera]').getByText('WhatsApp', { exact: false }).first().waitFor();
  assert.equal(await box(page).inputValue(), '');
  await context.close();
});
