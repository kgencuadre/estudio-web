// P071: ajustes de saludo, ausencia y horario desde la bandeja.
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

before(async () => {
  server = await startSampleServer(ROOT);
  browser = await launchBrowser();
});

after(async () => {
  await browser?.close();
  await server?.stop();
});

async function openPanel(width) {
  const context = await browser.newContext({ viewport: { width, height: 780 } });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  await page.goto(`${server.url}/admin?tab=chats`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Automáticos' }).click();
  await page.getByText('Horario de atención').waitFor();
  return page;
}

test('se guarda y se vuelve a leer', async () => {
  const page = await openPanel(375);
  await page.getByLabel('Aviso fuera de horario').check();
  await page.getByLabel('Texto de ausencia').fill('Volvemos pronto. Atendemos {horario}.');
  await page.getByRole('button', { name: 'Sáb' }).click();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.getByText('Guardado.').waitFor();
  await page.context().close();

  const again = await openPanel(375);
  assert.equal(await again.getByLabel('Aviso fuera de horario').isChecked(), true);
  assert.equal(await again.getByRole('button', { name: 'Sáb' }).getAttribute('aria-pressed'), 'true');
  assert.match(await again.getByText('Se rellenan solos').innerText(), /\{nombre\}.*\{negocio\}/);
  await again.getByRole('button', { name: 'Cerrar mensajes automáticos' }).click();
  await again.locator('[data-rapidas], section[aria-label="Mensajes automáticos"]').waitFor({ state: 'detached' });
  await again.context().close();
});

for (const width of [360, 375, 768, 1280]) {
  test(`los ajustes se ven bien (${width})`, async () => {
    const page = await openPanel(width);
    assert.deepEqual(await page.evaluate(measurePage), { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] });
    if (SHOTS) {
      await page.screenshot({ path: path.join(SHOTS, `arriba-${width}.png`) });
      await page.getByRole('button', { name: 'Guardar' }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(SHOTS, `abajo-${width}.png`) });
    }
    await page.context().close();
  });
}
