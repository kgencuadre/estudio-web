// Notas de voz con pausa y fallos medios de la revisión de cierre.
// Uso: node --test tests/bandeja-medios.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';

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

function fakeMicrophone() {
  navigator.mediaDevices.getUserMedia = async () => {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const output = audio.createMediaStreamDestination();
    tone.connect(output);
    tone.start();
    window.micTracks = output.stream.getTracks();
    return output.stream;
  };
}

async function openChat(channel = 'web', { width = 375 } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 700 }, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  await context.addInitScript(fakeMicrophone);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const list = await (await api('/conversations')).json();
  const conv = list.find((c) => c.session_key === `ejemplo-${channel}`);
  await page.goto(`${server.url}/admin-chat?conversation=${conv.id}`, { waitUntil: 'load' });
  await box(page).waitFor();
  return { page, conv };
}

const api = (path, body, method) => fetch(`${server.url}/api/admin${path}`, {
  method: method ?? (body ? 'POST' : 'GET'),
  headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' },
  body: body && JSON.stringify(body),
});
const box = (page) => page.getByRole('textbox', { name: 'Mensaje', exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const thread = (page) => page.locator('[data-hilo]');

test('la nota de voz se pausa, se reanuda, se borra para empezar de nuevo y se envía', async () => {
  const { page } = await openChat('instagram');
  await button(page, 'Grabar audio').click();
  await button(page, 'Pausar grabación').click();
  const status = page.locator('[data-redactor] [role="status"]');
  assert.match(await status.innerText(), /En pausa 0:00/);
  await page.waitForTimeout(1300);
  assert.match(await status.innerText(), /0:00/);
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await button(page, 'Reanudar grabación').click();
  await page.waitForFunction(() => /Grabando 0:01/.test(document.querySelector('[data-redactor]').textContent));
  await button(page, 'Cancelar grabación').click();
  await button(page, 'Grabar audio').click();
  await status.getByText(/Grabando 0:00/).waitFor();
  await button(page, 'Pausar grabación').click();
  await button(page, 'Enviar audio').click();
  await thread(page).locator('audio[src^="/uploads/chat/"]').waitFor({ state: 'attached' });
});

test('si la grabación se corta sola, la nota no se pierde', async () => {
  const { page } = await openChat('instagram');
  await button(page, 'Grabar audio').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.micTracks.forEach((track) => track.stop()));
  await page.getByText(/Grabación detenida/).waitFor();
  await button(page, 'Enviar audio').click();
  await thread(page).locator('audio[src^="/uploads/chat/"]').waitFor({ state: 'attached' });
});

test('mientras llega la foto de una respuesta rápida no se envía', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const form = new FormData();
  form.append('shortcut', 'lenta');
  form.append('text', 'Va la foto');
  form.append('file', new Blob([png], { type: 'image/png' }), 'foto.png');
  const made = await fetch(`${server.url}/api/admin/inbox/quick-replies`, { method: 'POST', headers: { Authorization: `Bearer ${server.token}` }, body: form });
  assert.ok(made.ok, `no se creó la respuesta rápida: ${made.status}`);
  const { page } = await openChat();
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(/uploads\//, async (route) => { await held; await route.continue(); });
  await box(page).fill('/len');
  await page.locator('[data-redactor]').getByText('Va la foto').first().waitFor();
  await box(page).press('Tab');
  await page.getByText('Trayendo la foto…').waitFor();
  assert.equal(await button(page, 'Enviar mensaje').isDisabled(), true);
  release();
  await page.locator('[data-redactor]').getByText(/📎/).waitFor();
  assert.equal(await button(page, 'Enviar mensaje').isDisabled(), false);
});

test('la sugerencia no pisa lo escrito y avisa si falla', async () => {
  const { page } = await openChat();
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/draft-reply', async (route) => { await held; await route.fulfill({ json: { draft: 'Sugerido' } }); });
  await button(page, 'Sugerir respuesta con IA').click();
  await box(page).fill('lo escribí yo');
  release();
  await page.getByText(/No se cambió lo que escribiste/).waitFor();
  assert.equal(await box(page).inputValue(), 'lo escribí yo');

  await page.unroute('**/draft-reply');
  await page.route('**/draft-reply', (route) => route.abort());
  await button(page, 'Sugerir respuesta con IA').click();
  await page.locator('[data-redactor] [role="alert"]').waitFor();
});

test('un reenvío que falla con la hoja cerrada avisa', async () => {
  const { page, conv } = await openChat();
  await api(`/conversations/${conv.id}/reply`, { message: 'para reenviar' });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/forward', async (route) => { await held; await route.abort(); });
  await thread(page).getByText('para reenviar').waitFor();
  await button(page, 'Acciones del mensaje').last().click();
  await button(page, 'Reenviar').click();
  await page.locator('dialog li button, [role="dialog"] li button').first().click();
  await page.keyboard.press('Escape');
  release();
  await page.getByText(/No se reenvió/).waitFor();
});

test('en Instagram se avisa de que la reacción solo se ve aquí', async () => {
  const { page, conv } = await openChat('instagram');
  await api(`/conversations/${conv.id}/reply`, { message: 'reacciona' });
  await thread(page).getByText('reacciona').waitFor();
  await button(page, 'Acciones del mensaje').last().click();
  await page.getByText(/solo se ven en esta bandeja/).waitFor();
});

test('al vencer la pausa, el rótulo se actualiza solo', async () => {
  const { page, conv } = await openChat();
  const until = Date.now() + 3000;
  await page.route(/\/api\/admin\/conversations\?/, async (route) => {
    const response = await route.fetch();
    const list = await response.json();
    const paused = Date.now() < until;
    const soon = new Date(until).toISOString();
    await route.fulfill({ json: list.map((c) => (c.id === conv.id ? { ...c, ai_paused: paused, ai_resume_at: paused ? soon : null } : c)) });
  });
  await page.reload();
  const label = page.getByTitle(/La IA vuelve a las/);
  await label.waitFor();
  await label.waitFor({ state: 'detached' });
});
