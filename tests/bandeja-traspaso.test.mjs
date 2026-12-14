// P074: se ve quién respondió, la pausa de la IA y el pedido de ayuda.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.CAPTURAS;
let server;
let browser;
let chat;

const api = async (url, body) => (await fetch(`${server.url}${url}`, {
  method: body ? 'POST' : 'GET',
  headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' },
  body: body && JSON.stringify(body),
})).json();

before(async () => {
  server = await startSampleServer(ROOT);
  browser = await launchBrowser();
  // Sin claves de IA, la respuesta es la de reserva: la IA no supo y pide ayuda.
  const { session_id: sessionId } = await api('/api/chat/session', {});
  await api('/api/chat', { session_id: sessionId, message: '¿hacen envíos a la luna?' });
  chat = (await api('/api/admin/conversations')).find((c) => c.needs_help);
  assert.ok(chat, 'el chat quedó pidiendo ayuda');
});

after(async () => {
  await browser?.close();
  await server?.stop();
});

async function openChat(width) {
  const context = await browser.newContext({ viewport: { width, height: 780 } });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  await page.goto(`${server.url}/admin?tab=chats&conversation=${chat.id}`, { waitUntil: 'networkidle' });
  return page;
}

test('pide ayuda en la lista y, al contestar, queda pausada la IA y firmado', async () => {
  const page = await openChat(1280);
  const row = page.locator(`[data-conversacion="${chat.id}"]`);
  await row.locator('[data-ayuda]').waitFor();
  await page.locator('[data-mensaje]').getByText('IA ·').first().waitFor();
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'ayuda-1280.png') });
  await page.getByRole('textbox', { name: 'Mensaje', exact: true }).fill('Te ayudo yo');
  await page.getByRole('textbox', { name: 'Mensaje', exact: true }).press('Enter');
  await page.locator('[data-mensaje]').getByText('Dueño ·').waitFor();
  await row.locator('[data-ayuda]').waitFor({ state: 'detached' });
  await page.getByTitle(/La IA vuelve a las/).waitFor();
  await page.context().close();
});

for (const width of [360, 375, 768, 1280]) {
  test(`el chat y los ajustes de la espera se ven bien (${width})`, async () => {
    const page = await openChat(width);
    const clean = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
    assert.deepEqual(await page.evaluate(measurePage), clean);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `pausa-${width}.png`) });
    if (width < 768) await page.getByRole('button', { name: /Volver/ }).click();
    await page.getByRole('button', { name: 'Automáticos' }).click();
    await page.getByLabel(/Minutos que la IA espera/).waitFor();
    assert.deepEqual(await page.evaluate(measurePage), clean);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `espera-${width}.png`) });
    await page.context().close();
  });
}
