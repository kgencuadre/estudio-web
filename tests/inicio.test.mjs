// Inicio del panel: las cifras de «qué hacer hoy» salen de las mismas tablas que el resto del panel.
// Uso: node --test tests/inicio.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

let server;
let browser;

const api = async (path, method = 'GET', body) => {
  const response = await fetch(`${server.url}/api${path.startsWith('/whatsapp') ? '' : '/admin'}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${server.token}` },
    body: body && JSON.stringify(body),
  });
  assert.ok(response.ok, `${method} ${path}: ${response.status}`);
  return response.json();
};
const today = () => new Intl.DateTimeFormat('en-CA').format(new Date());

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  const [client] = await api('/clients');
  await api('/appointments', 'POST', { title: 'Sesión de hoy', client_id: client.id, date: today(), time: '10:00' });
  await api('/appointments', 'POST', { title: 'Cancelada de hoy', is_personal: true, date: today(), time: '12:00', status: 'cancelada' });
  // Con la IA en pausa, el mensaje entrante queda sin respuesta.
  const message = { phone: '+56900000199', name: 'Elena Inventada', message: 'Hola' };
  await api('/whatsapp/simulate', 'POST', message);
  const chat = (await api('/conversations')).find((c) => c.session_key.endsWith(message.phone));
  await api(`/conversations/${chat.id}/toggle-ai`, 'PATCH');
  await api('/whatsapp/simulate', 'POST', { ...message, message: '¿Siguen ahí?' });
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open() {
  const context = await browser.newContext({ viewport: { width: 375, height: 800 }, reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/admin`, { waitUntil: 'networkidle' });
  return page;
}

const block = (page, name) => page.getByRole('region', { name, exact: true });
const figure = async (page, name) => Number(await block(page, name).locator('[data-cifra]').innerText());

async function expected() {
  const [appointments, conversations, clients, bookings] = await Promise.all(
    ['/appointments', '/conversations', '/clients', '/bookings'].map((path) => api(path)),
  );
  return {
    'Sesiones de hoy': appointments.filter((a) => a.date === today() && a.status !== 'cancelada').length,
    'Mensajes sin responder': conversations.filter((c) => !c.is_archived && c.messages.at(-1)?.role === 'user').length,
    'Pagos pendientes': clients.filter((c) => c.total_amount - c.amount_paid > 0).length,
    'Solicitudes nuevas': bookings.filter((b) => b.status === 'nuevo').length,
  };
}

test('las cifras de Inicio coinciden con las tablas', async () => {
  const page = await open();
  const figures = await expected();
  for (const [name, value] of Object.entries(figures)) {
    assert.ok(value > 0, `${name}: los datos de ejemplo no la ejercitan`);
    assert.equal(await figure(page, name), value, name);
  }
  await page.context().close();
});

test('cada bloque lleva a su acción', async () => {
  const page = await open();
  await block(page, 'Mensajes sin responder').getByRole('button', { name: /Responder a/ }).first().click();
  await page.waitForURL(/conversation=\d+/);
  await page.goBack();
  await block(page, 'Sesiones de hoy').getByRole('button', { name: 'Ver agenda' }).click();
  await page.waitForURL(/tab=agenda/);
  await page.goBack();
  await block(page, 'Pagos pendientes').getByRole('button', { name: /Registrar pago de/ }).first().click();
  await page.getByRole('heading', { name: /Editar/ }).waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  const before = (await expected())['Solicitudes nuevas'];
  await block(page, 'Solicitudes nuevas').getByRole('button', { name: /Convertir en cliente/ }).first().click();
  await page.waitForURL(/tab=clients/);
  assert.equal((await expected())['Solicitudes nuevas'], before - 1);
  await page.context().close();
});
