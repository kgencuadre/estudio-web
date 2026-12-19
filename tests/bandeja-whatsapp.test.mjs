// Paridad con WhatsApp (informe V0.5, 18-dic-2026): fijar, info, archivos y enlaces, no leídos,
// búsqueda dentro del filtro, traducir con el navegador y cristal.
// Uso: node --test tests/bandeja-whatsapp.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
let server;
let browser;
let chat;

before(async () => {
  server = await startSampleServer(ROOT);
  browser = await launchBrowser();
  chat = (await api('/api/admin/conversations')).find((c) => c.session_key === 'ejemplo-web');
  await api(`/api/admin/conversations/${chat.id}/reply`, 'POST', { message: 'La clave es zafiro' });
  await api(`/api/admin/conversations/${chat.id}/reply`, 'POST', { message: 'Precios en https://ejemplo.com/precios' });
});

after(async () => {
  await browser?.close();
  await server?.stop();
});

async function api(route, method = 'GET', body, auth = true) {
  const headers = { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${server.token}` } : {}) };
  const response = await fetch(`${server.url}${route}`, { method, headers, body: body && JSON.stringify(body) });
  assert.ok(response.ok, `${method} ${route}: ${response.status}`);
  return response.json();
}

async function openPanel(width, query = '', init) {
  const context = await browser.newContext({ viewport: { width, height: 780 }, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/admin?tab=chats${query}`, { waitUntil: 'networkidle' });
  return page;
}

const message = (page, text) => page.locator('[data-mensaje]').filter({ hasText: text });
async function openActions(page, text) {
  await message(page, text).getByRole('button', { name: 'Acciones del mensaje' }).click();
}

test('fijar un mensaje lo deja arriba del hilo y se puede quitar', async () => {
  const page = await openPanel(375, `&conversation=${chat.id}`);
  await page.locator('[data-hilo]').waitFor();
  assert.equal(await page.locator('[data-fijado]').count(), 0);
  await openActions(page, 'La clave es zafiro');
  await page.getByRole('button', { name: 'Fijar mensaje' }).click();
  await page.locator('[data-fijado]').waitFor();
  assert.match(await page.locator('[data-fijado]').innerText(), /zafiro/);
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);

  await openActions(page, 'La clave es zafiro');
  await page.getByRole('button', { name: 'Desfijar mensaje' }).click();
  await page.locator('[data-fijado]').waitFor({ state: 'detached' });
  await page.context().close();
});

test('«Info» muestra quién lo escribió, cuándo y sus marcas', async () => {
  const page = await openPanel(375, `&conversation=${chat.id}`);
  await openActions(page, 'La clave es zafiro');
  await page.getByRole('button', { name: 'Info' }).click();
  const info = page.locator('[data-info]');
  await info.waitFor();
  const text = await info.innerText();
  assert.match(text, /De/);
  assert.match(text, /Fecha/);
  assert.match(text, /Fijado\s+No/);
  await page.context().close();
});

test('la galería junta los enlaces del chat', async () => {
  const page = await openPanel(375, `&conversation=${chat.id}`);
  await page.getByRole('button', { name: 'Archivos y enlaces' }).click();
  const links = page.locator('[data-enlaces] a');
  await links.first().waitFor();
  assert.equal(await links.first().getAttribute('href'), 'https://ejemplo.com/precios');
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await page.context().close();
});

test('el separador marca desde qué mensaje no se había leído', async () => {
  const session = (await api('/api/chat/session', 'POST', undefined, false)).session_id;
  await api('/api/chat', 'POST', { session_id: session, message: 'Hola, ¿cuánto cuesta?' }, false);
  await api('/api/chat', 'POST', { session_id: session, message: '¿Y hacen sesiones en exteriores?' }, false);
  const fresh = (await api('/api/admin/conversations')).find((c) => c.session_key === `web:${session.split('.')[0]}`);
  const page = await openPanel(375, `&conversation=${fresh.id}`);
  const separator = page.locator('[data-no-leidos]');
  await separator.waitFor();
  assert.match(await separator.innerText(), /\d+ mensajes? no leídos?/);
  await page.waitForTimeout(800); // abrir el chat lo da por leído; el separador se queda
  assert.equal(await separator.count(), 1);
  await page.context().close();
});

test('con un filtro activo, buscar solo encuentra mensajes de esos chats', async () => {
  const page = await openPanel(375);
  const box = page.getByPlaceholder('Buscar chat o mensaje...');
  await box.fill('zafiro');
  await page.locator('[data-hallazgo]').first().waitFor();
  await page.getByRole('button', { name: '★ Destacados', exact: true }).click();
  await page.getByText('Ningún mensaje dice eso.').waitFor();
  assert.equal(await page.locator('[data-hallazgo]').count(), 0);
  await page.context().close();
});

test('traducir usa el traductor del navegador y no se ofrece sin él', async () => {
  const stub = () => {
    window.LanguageDetector = { create: async () => ({ detect: async () => [{ detectedLanguage: 'en' }] }) };
    window.Translator = { create: async () => ({ translate: async (text) => `ES:${text}` }) };
  };
  const withTranslator = await openPanel(375, `&conversation=${chat.id}`, stub);
  await openActions(withTranslator, 'La clave es zafiro');
  await withTranslator.getByRole('button', { name: 'Traducir al español' }).click();
  await withTranslator.locator('[data-traduccion]').filter({ hasText: 'ES:La clave es zafiro' }).waitFor();
  await withTranslator.context().close();

  const without = await openPanel(375, `&conversation=${chat.id}`, () => { delete window.Translator; delete window.LanguageDetector; });
  await openActions(without, 'La clave es zafiro');
  await without.getByRole('button', { name: 'Info' }).waitFor();
  assert.equal(await without.getByRole('button', { name: 'Traducir al español' }).count(), 0);
  await without.context().close();
});

test('la cabecera y el cuadro de escribir llevan cristal', async () => {
  const page = await openPanel(1280, `&conversation=${chat.id}`);
  await page.locator('[data-cabecera]').waitFor();
  for (const selector of ['[data-cabecera]', '[data-redactor]', '[data-barra-hilo]']) {
    const filter = await page.locator(selector).evaluate((node) => getComputedStyle(node).backdropFilter);
    assert.notEqual(filter, 'none', selector);
  }
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await page.context().close();
});
