// P064: lo que se escribe en una pestaña aparece en la otra en menos de 2 segundos, sin recargar.
// Uso: node --test tests/bandeja-en-vivo.test.mjs   (necesita frontend/dist al día)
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

async function openInbox() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${server.url}/admin-chat`, { waitUntil: 'load' });
  await page.locator('[data-conversacion]').first().click();
  return page;
}

test('lo respondido en una pestaña se ve en la otra en menos de 2 segundos', async () => {
  const [sender, watcher] = [await openInbox(), await openInbox()];
  const text = `Aviso en vivo ${Date.now()}`;
  await watcher.waitForTimeout(1000);
  const id = await watcher.locator('[aria-current="true"]').first().evaluate((el) => el.closest('[data-conversacion]').dataset.conversacion);

  const began = Date.now();
  const status = await sender.evaluate(async ([token, convId, message]) => (await fetch(`/api/admin/conversations/${convId}/reply`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  })).status, [server.token, id, text]);
  assert.equal(status, 200);

  await watcher.getByText(text, { exact: true }).first().waitFor({ timeout: 2000 });
  assert.ok(Date.now() - began < 2000);
});
