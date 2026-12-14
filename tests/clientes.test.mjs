// Clientes y solicitudes desde el celular: buscar, ver la historia, llamar, escribir y convertir.
// Uso: node --test tests/clientes.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const WIDTHS = [360, 375, 768, 1280];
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
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/admin?tab=${tab}`, { waitUntil: 'networkidle' });
  return page;
}

const card = (page, name) => page.getByRole('article', { name });
const expand = (page, name) => card(page, name).getByRole('button', { name: `Ver ficha de ${name}` }).click();

test('la lista se busca por nombre y se llama o escribe en un toque', async () => {
  const page = await open('clients');
  await page.getByRole('searchbox', { name: 'Buscar cliente' }).fill('bruno');
  assert.equal(await page.getByRole('article').count(), 1);
  const call = card(page, 'Bruno Ficticio').getByRole('link', { name: 'Llamar a Bruno Ficticio' });
  assert.match(await call.getAttribute('href'), /^tel:\+569/);
  const write = card(page, 'Bruno Ficticio').getByRole('link', { name: 'WhatsApp a Bruno Ficticio' });
  assert.match(await write.getAttribute('href'), /^https:\/\/wa\.me\/569/);
  await page.context().close();
});

test('la ficha muestra pagos, citas, chats y galerías', async () => {
  const page = await open('clients');
  await expand(page, 'Ana Ejemplo');
  const file = card(page, 'Ana Ejemplo');
  for (const name of ['Pagos', 'Sesiones', 'Chats', 'Galerías']) await file.getByRole('region', { name }).waitFor();
  await file.getByRole('region', { name: 'Pagos' }).getByText('Saldo').waitFor();
  await file.getByRole('region', { name: 'Sesiones' }).getByText('Sesión de Ana Ejemplo').waitFor();
  await file.getByRole('region', { name: 'Galerías' }).getByText('Galería de ejemplo').waitFor();
  await file.getByRole('region', { name: 'Chats' }).getByRole('button', { name: /Abrir chat/ }).click();
  await page.waitForURL(/conversation=\d+/);
  await page.context().close();
});

test('medidor en cero en clientes (con la ficha abierta) y en solicitudes', async () => {
  for (const width of WIDTHS) {
    const clients = await open('clients', width);
    await expand(clients, 'Ana Ejemplo');
    await card(clients, 'Ana Ejemplo').getByRole('region', { name: 'Galerías' }).waitFor();
    assert.deepEqual(await clients.evaluate(measurePage), CLEAN, `clientes a ${width}`);
    await clients.context().close();
    const bookings = await open('bookings', width);
    await card(bookings, 'Diego Imaginario').waitFor();
    assert.deepEqual(await bookings.evaluate(measurePage), CLEAN, `solicitudes a ${width}`);
    await bookings.context().close();
  }
});

test('convertir una solicitud desde el celular', async () => {
  const page = await open('bookings');
  await page.getByRole('searchbox', { name: 'Buscar solicitud' }).fill('diego');
  await card(page, 'Diego Imaginario').getByRole('button', { name: 'Convertir en cliente' }).click();
  await page.waitForURL(/tab=clients/);
  await card(page, 'Diego Imaginario').waitFor();
  await page.context().close();
});

test('registrar un abono baja el saldo, deja comprobante y avisa si se pasa', async () => {
  const page = await open('clients');
  await expand(page, 'Bruno Ficticio');
  const pagos = card(page, 'Bruno Ficticio').getByRole('region', { name: 'Pagos' });
  await pagos.getByRole('button', { name: 'Registrar abono' }).click();
  assert.deepEqual(await page.evaluate(measurePage), CLEAN, 'formulario de abono');
  await pagos.getByLabel('Monto').fill('5000');
  await pagos.getByLabel('Medio de pago').selectOption('efectivo');
  await pagos.getByRole('button', { name: 'Guardar abono' }).click();
  await pagos.getByText('$15.000').waitFor();
  const download = page.waitForEvent('download');
  await pagos.getByRole('button', { name: /Comprobante del/ }).click();
  assert.match((await download).suggestedFilename(), /^comprobante-\d+\.pdf$/);

  await pagos.getByRole('button', { name: 'Registrar abono' }).click();
  await pagos.getByLabel('Monto').fill('90000');
  await pagos.getByRole('button', { name: 'Guardar abono' }).click();
  await pagos.getByRole('alert').getByText(/más que el total/).waitFor();
  assert.deepEqual(await page.evaluate(measurePage), CLEAN, 'aviso de abono de más');
  await pagos.getByRole('button', { name: 'Registrar de todos modos' }).click();
  await pagos.getByText('$115.000').waitFor();
  await page.context().close();
});

test('guardar una ficha abierta desde antes no pisa lo que se abonó mientras tanto', async () => {
  const page = await open('clients');
  await expand(page, 'Ana Ejemplo');
  await card(page, 'Ana Ejemplo').getByRole('button', { name: 'Editar cliente' }).click();
  const paid = () => page.evaluate(async (token) => {
    const res = await fetch('/api/admin/clients', { headers: { Authorization: `Bearer ${token}` } });
    return (await res.json()).find((c) => c.name === 'Ana Ejemplo');
  }, server.token);
  const before = await paid();
  const added = await page.evaluate(async ([token, id]) => (await fetch(`/api/admin/clients/${id}/payments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: 100, paid_on: '2026-10-01', method: 'efectivo', allow_credit: true }),
  })).status, [server.token, before.id]);
  assert.equal(added, 200);
  await page.getByRole('button', { name: 'Actualizar Cliente' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal((await paid()).amount_paid, before.amount_paid + 100);
  await page.context().close();
});
