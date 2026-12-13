// Reserva por pasos en un navegador real. Necesita frontend/dist al día.
// Uso: node --test tests/reserva.test.mjs   (CAPTURAS=carpeta para guardar imágenes)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const iso = (offset) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date(Date.now() + offset * 86400000));
const BLOCKED = iso(2);
const FREE = iso(3);
let server;
let browser;
let page;

const api = (path, options = {}) => fetch(`${server.url}${path}`, {
  ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${server.token}` },
});

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  const saved = await api('/api/admin/site-settings', {
    method: 'PUT',
    body: JSON.stringify({ booking_times: '10:00, 16:00', booking_weekdays: '1,2,3,4,5,6,7', booking_blocked_dates: BLOCKED, contact_phone: '+56 9 1111 2222' }),
  });
  assert.equal(saved.status, 200, await saved.text());
  browser = await launchBrowser();
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(width) {
  await page?.close();
  page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/`, { waitUntil: 'networkidle' });
}
const booking = () => page.locator('#reservar');
const check = async (width, name) => {
  const result = await page.evaluate(measurePage);
  for (const [kind, list] of Object.entries(result)) assert.deepEqual(list, [], `${kind} en ${name} a ${width}`);
  if (process.env.CAPTURAS) await booking().screenshot({ path: join(process.env.CAPTURAS, `${name}-${width}.png`) });
};

test('desde el celular se reserva paso a paso y se crea la solicitud', async () => {
  for (const width of [360, 375, 768, 1280]) {
    await open(width);
    await check(width, 'paso-servicio');
    await booking().getByRole('button', { name: /10 Fotografías/ }).click();
    await booking().locator(`[data-date="${FREE}"]`).click();
    assert.equal(await booking().locator(`[data-date="${BLOCKED}"]`).count(), 0, 'el día bloqueado no se ofrece');
    await check(width, 'paso-dia');
    await booking().getByRole('button', { name: width === 375 ? '10:00' : '16:00', exact: true }).click();
    await booking().getByLabel('Nombre completo').fill(`Prueba ${width}`);
    await booking().getByLabel('Teléfono').fill('+56 9 3333 4444');
    await check(width, 'paso-datos');
    if (width !== 375) continue;

    await booking().getByRole('button', { name: 'Enviar solicitud' }).click();
    await booking().getByRole('status').waitFor();
    const href = await booking().getByRole('link', { name: /WhatsApp/ }).getAttribute('href');
    assert.match(href, /^https:\/\/wa\.me\/56911112222\?text=/);
    assert.match(decodeURIComponent(href), /10 Fotografías[\s\S]*10:00/);
    await check(width, 'confirmacion');

    const created = (await (await api('/api/admin/bookings')).json()).find((item) => item.name === 'Prueba 375');
    assert.equal(created.preferred_date, FREE);
    assert.equal(created.preferred_time, '10:00');
    assert.equal(created.package_name, '10 Fotografías');
  }
});

test('se puede volver atrás y reservar sin fecha todavía', async () => {
  await open(375);
  await booking().getByRole('button', { name: /Aún no decido/ }).click();
  await booking().getByRole('button', { name: 'Atrás' }).click();
  await booking().getByRole('button', { name: /5 Fotografías/ }).click();
  await booking().getByRole('button', { name: 'Aún no sé la fecha' }).click();

  assert.ok(await booking().getByLabel('Nombre completo').isVisible());
});

test('si la hora se ocupa mientras tanto, lo dice y deja elegir otra', async () => {
  await open(375);
  await booking().getByRole('button', { name: /5 Fotografías/ }).click();
  await booking().locator(`[data-date="${iso(4)}"]`).click();
  await booking().getByRole('button', { name: '10:00', exact: true }).click();
  const taken = await api('/api/admin/appointments', { method: 'POST', body: JSON.stringify({ title: 'Ocupado', is_personal: true, date: iso(4), time: '10:00', duration_minutes: 60 }) });
  assert.equal(taken.status, 200, await taken.text());
  await booking().getByLabel('Nombre completo').fill('Tarde');
  await booking().getByLabel('Teléfono').fill('+56 9 5555 6666');
  await booking().getByRole('button', { name: 'Enviar solicitud' }).click();
  await booking().getByRole('alert').waitFor();
  await booking().getByRole('button', { name: 'Elegir otra hora' }).click();
  await booking().locator(`[data-date="${iso(4)}"]`).click();

  assert.equal(await booking().getByRole('button', { name: '10:00', exact: true }).count(), 0);
  assert.equal(await booking().getByRole('button', { name: '16:00', exact: true }).count(), 1);
});
