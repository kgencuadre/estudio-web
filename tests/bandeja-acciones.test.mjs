// P067: citar, reenviar, reaccionar, copiar, destacar y borrar de la bandeja, desde el celular.
// Uso: node --test tests/bandeja-acciones.test.mjs   (necesita frontend/dist al día)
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

async function api(path, body) {
  const headers = { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' };
  const response = await fetch(`${server.url}${path}`, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

const chat = async (channel) => (await api('/api/admin/conversations')).find((c) => c.session_key === `ejemplo-${channel}`);

/** Cada prueba actúa sobre un mensaje propio, recién enviado. */
async function newMessage(text) {
  const { id } = await chat('web');
  await api(`/api/admin/conversations/${id}/reply`, { message: text });
}

// Por la red local (sin https) el navegador no ofrece portapapeles: se registra lo que se copie.
function plainHttp() {
  Object.defineProperty(navigator, 'clipboard', { value: undefined });
  document.addEventListener('copy', () => { window.copied = document.activeElement?.value; });
}

async function openThread(width, channel = 'web') {
  const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1280, isMobile: width < 768, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  await context.addInitScript(plainHttp);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/admin?tab=chats`, { waitUntil: 'networkidle' });
  const { contact_name: name } = await chat(channel);
  await page.locator('[data-conversacion]').filter({ hasText: name }).click();
  await page.locator('[data-cabecera]').waitFor();
  return { context, page };
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const bubble = (page, text) => page.locator('[data-hilo] [data-mensaje]').filter({ hasText: text }).last();

async function choose(page, text, action) {
  await bubble(page, text).getByRole('button', { name: 'Acciones del mensaje' }).click();
  await button(page, action).click();
}

async function send(page, text) {
  await page.getByRole('textbox', { name: 'Mensaje', exact: true }).fill(text);
  await button(page, 'Enviar mensaje').click();
}

test('responder citando: la cita se ve en el panel', async () => {
  await newMessage('La sesión dura una hora');
  const { context, page } = await openThread(375);
  await choose(page, 'La sesión dura una hora', 'Responder');
  await page.locator('[data-redactor]').getByText('La sesión dura una hora').waitFor();
  await send(page, 'Y son veinte fotos');
  await bubble(page, 'Y son veinte fotos').locator('[data-cita]').getByText('La sesión dura una hora').waitFor();
  assert.equal(await button(page, 'Cancelar respuesta').count(), 0);
  await context.close();
});

test('la cita se puede cancelar antes de enviar', async () => {
  await newMessage('Mensaje para no citar');
  const { context, page } = await openThread(360);
  await choose(page, 'Mensaje para no citar', 'Responder');
  await button(page, 'Cancelar respuesta').click();
  await send(page, 'Sin cita');
  await bubble(page, 'Sin cita').waitFor();
  assert.equal(await bubble(page, 'Sin cita').locator('[data-cita]').count(), 0);
  await context.close();
});

test('reaccionar y quitar la reacción', async () => {
  await newMessage('Nos vemos el sábado');
  const { context, page } = await openThread(375);
  await choose(page, 'Nos vemos el sábado', 'Reaccionar con 👍');
  await bubble(page, 'Nos vemos el sábado').locator('[data-reaccion]').getByText('👍').waitFor();
  await choose(page, 'Nos vemos el sábado', 'Reaccionar con 👍');
  await bubble(page, 'Nos vemos el sábado').locator('[data-reaccion]').waitFor({ state: 'detached' });
  await context.close();
});

test('destacar y quitar el destacado', async () => {
  await newMessage('Dirección del estudio');
  const { context, page } = await openThread(360);
  await choose(page, 'Dirección del estudio', 'Destacar');
  await bubble(page, 'Dirección del estudio').getByRole('img', { name: 'Destacado' }).waitFor();
  await choose(page, 'Dirección del estudio', 'Quitar destacado');
  await bubble(page, 'Dirección del estudio').getByRole('img', { name: 'Destacado' }).waitFor({ state: 'detached' });
  await context.close();
});

test('copiar funciona también sin https', async () => {
  await newMessage('Cuenta para el abono');
  const { context, page } = await openThread(375);
  await choose(page, 'Cuenta para el abono', 'Copiar');
  await page.getByText('Mensaje copiado').waitFor();
  assert.equal(await page.evaluate(() => window.copied), 'Cuenta para el abono');
  await context.close();
});

test('reenviar a otro chat', async () => {
  await newMessage('Catálogo de temporada');
  const { context, page } = await openThread(375);
  const { contact_name: target } = await chat('whatsapp');
  await choose(page, 'Catálogo de temporada', 'Reenviar');
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(target) }).click();
  // El chat real de WhatsApp no está conectado: el fallo se dice, no se calla.
  await page.getByRole('dialog').getByRole('alert').waitFor();
  const { contact_name: other } = await chat('instagram');
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(other) }).click();
  await page.getByText('Mensaje reenviado').waitFor();
  const last = (await chat('instagram')).messages.at(-1);
  assert.deepEqual([last.content, last.meta.forwarded], ['Catálogo de temporada', true]);
  await context.close();
});

test('borrar de la bandeja pide confirmación y lo saca solo de aquí', async () => {
  await newMessage('Mensaje equivocado');
  const { context, page } = await openThread(375);
  await choose(page, 'Mensaje equivocado', 'Borrar');
  await page.getByRole('dialog').getByText('La otra persona lo seguirá viendo').waitFor();
  await button(page, 'Cancelar').click();
  await bubble(page, 'Mensaje equivocado').waitFor();
  await choose(page, 'Mensaje equivocado', 'Borrar');
  await button(page, 'Borrar de la bandeja').click();
  await page.locator('[data-hilo]').getByText('Mensaje equivocado').waitFor({ state: 'detached' });
  await context.close();
});

test('también sobre mensajes antiguos ya cargados', async () => {
  await newMessage('El primero de la tanda');
  for (let index = 0; index < 55; index += 1) await newMessage(`Relleno ${index}`);
  const { context, page } = await openThread(375);
  await button(page, 'Ver mensajes anteriores').click();
  await choose(page, 'El primero de la tanda', 'Destacar');
  await bubble(page, 'El primero de la tanda').getByRole('img', { name: 'Destacado' }).waitFor();
  await choose(page, 'El primero de la tanda', 'Borrar');
  await button(page, 'Borrar de la bandeja').click();
  await page.locator('[data-hilo]').getByText('El primero de la tanda').waitFor({ state: 'detached' });
  await context.close();
});

test('el chat público muestra la cita y la reacción', async () => {
  const context = await browser.newContext({ viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${server.url}/chat`, { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: 'Escribe tu mensaje' }).fill('¿Atienden domingos?');
  await page.getByRole('textbox', { name: 'Escribe tu mensaje' }).press('Enter');
  const find = async () => (await api('/api/admin/conversations')).find((c) => c.messages.some((m) => m.content === '¿Atienden domingos?'));
  let conversation;
  for (let attempt = 0; attempt < 30 && !conversation; attempt += 1) {
    conversation = await find();
    if (!conversation) await page.waitForTimeout(200);
  }
  const question = conversation.messages.find((m) => m.content === '¿Atienden domingos?');
  await api(`/api/admin/conversations/${conversation.id}/reply`, { message: 'Sí, por la mañana', reply_to_id: question.id });
  const headers = { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' };
  await fetch(`${server.url}/api/admin/inbox/messages/${question.id}`, { method: 'PATCH', headers, body: JSON.stringify({ reaction: '❤️' }) });
  const log = page.getByRole('log');
  await log.locator('[data-cita]').getByText('¿Atienden domingos?').waitFor();
  await log.locator('[data-reaccion]').getByText('❤️').waitFor();
  await context.close();
});

test('el menú y los mensajes con marcas cumplen las medidas', async () => {
  await newMessage('Medidas del menú');
  for (const width of [360, 375, 768, 1280]) {
    const { context, page } = await openThread(width);
    assert.deepEqual(await page.evaluate(measurePage), CLEAN, `conversación a ${width}px`);
    await bubble(page, 'Medidas del menú').getByRole('button', { name: 'Acciones del mensaje' }).click();
    assert.deepEqual(await page.evaluate(measurePage), CLEAN, `menú a ${width}px`);
    await context.close();
  }
});
