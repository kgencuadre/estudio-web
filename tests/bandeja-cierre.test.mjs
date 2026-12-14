// P077: fallos encontrados en la revisión de cierre de la bandeja.
// Uso: node --test tests/bandeja-cierre.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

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

async function openPanel(path = '/admin-chat', init) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${server.url}${path}`, { waitUntil: 'load' });
  await page.locator('[data-conversacion]').first().waitFor();
  return page;
}

const api = (path, body) => fetch(`${server.url}/api/admin${path}`, {
  method: body ? 'POST' : 'GET',
  headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' },
  body: body && JSON.stringify(body),
});

test('pedir un chat que no está cargado no abre ni marca otro', async () => {
  const page = await openPanel('/admin-chat?conversation=999999');
  await page.getByRole('button', { name: 'Volver a la lista' }).waitFor();
  assert.equal(await page.locator('[data-hilo]').count(), 0);
});

const SLOW_MIC = () => {
  window.mic = { calls: 0, stopped: 0, grant: [] };
  navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => {
    window.mic.calls += 1;
    window.mic.grant.push(() => {
      const context = new AudioContext();
      const stream = context.createMediaStreamDestination().stream;
      stream.getTracks().forEach((track) => { track.stop = () => { window.mic.stopped += 1; }; });
      resolve(stream);
    });
  });
};

test('el micrófono pedido dos veces o ya fuera del chat no queda encendido', async () => {
  const page = await openPanel('/admin-chat', SLOW_MIC);
  await page.locator('[data-conversacion]').first().click();
  const mic = page.getByRole('button', { name: 'Grabar audio' });
  await mic.click();
  await mic.click();
  assert.equal(await page.evaluate(() => window.mic.calls), 1);

  await page.locator('[data-conversacion]').nth(1).click();
  await page.evaluate(() => window.mic.grant.forEach((grant) => grant()));
  await page.waitForFunction(() => window.mic.stopped === 1);
});

test('tras ver los anteriores, los mensajes nuevos no dejan huecos', async () => {
  const [chat] = await (await api('/conversations')).json();
  const texts = Array.from({ length: 62 }, (_, i) => `hueco ${String(i + 1).padStart(2, '0')}`);
  for (const message of texts.slice(0, 60)) assert.equal((await api(`/conversations/${chat.id}/reply`, { message })).status, 200);
  const page = await openPanel(`/admin-chat?conversation=${chat.id}`);
  const thread = page.locator('[data-hilo]');
  await page.getByRole('button', { name: /anteriores/i }).click();
  await thread.getByText(texts[0], { exact: true }).waitFor();

  for (const message of texts.slice(60)) await api(`/conversations/${chat.id}/reply`, { message });
  await thread.getByText(texts[61], { exact: true }).waitFor();
  const missing = [];
  for (const text of texts) if (await thread.getByText(text, { exact: true }).count() !== 1) missing.push(text);
  assert.deepEqual(missing, []);
});

test('un envío fallido se ve en la lista y avisa antes de recargar', async () => {
  const page = await openPanel();
  await page.route('**/reply', (route) => route.abort());
  await page.locator('[data-conversacion]').first().click();
  const box = page.getByRole('textbox', { name: 'Mensaje', exact: true });
  await box.fill('no va a salir');
  await box.press('Enter');
  await page.locator('[data-conversacion]').nth(1).click();
  await page.locator('[data-conversacion] [data-fallido]').waitFor();
  const warns = await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  assert.equal(warns, true);
});
