// Portal del cliente en un navegador real. Necesita frontend/dist al día.
// Uso: node --test tests/portal.test.mjs   (CAPTURAS=carpeta para guardar imágenes)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const WIDTHS = [360, 375, 768, 1280];
const PASSWORD = 'clave-de-prueba-123';

let server;
let browser;
let page;

async function api(url, method, body) {
  const response = await fetch(`${server.url}${url}`, {
    method, headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.ok(response.ok, `${url} → ${response.status}`);
  return response.json();
}

async function seedClient(name, email, total, paid, date) {
  const client = await api('/api/admin/clients', 'POST', { name, email, total_amount: total, amount_paid: paid });
  await api(`/api/admin/clients/${client.id}/portal-account`, 'PUT', { email, password: PASSWORD });
  await api('/api/admin/appointments', 'POST', { client_id: client.id, title: `Sesión de ${name}`, date, time: '11:00', location: 'Estudio central' });
  await api('/api/admin/galleries', 'POST', { title: `Galería de ${name}`, client_id: client.id });
  return client;
}

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  await seedClient('Valentina Prueba', 'valentina@example.test', 150000, 50000, '2030-05-02');
  await seedClient('Otra Persona', 'otra@example.test', 999000, 0, '2030-05-09');
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(width, path = '/cliente') {
  await page?.context().close();
  const context = await browser.newContext({ viewport: { width, height: 740 }, reducedMotion: 'reduce' });
  page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}${path}`);
  await page.getByRole('heading', { level: 1 }).waitFor();
}
async function signIn(password = PASSWORD) {
  await page.getByLabel('Correo').fill('valentina@example.test');
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
}
const clean = async (name, width) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: join(process.env.CAPTURAS, `${name}-${width}.png`), fullPage: true });
  const result = await page.evaluate(measurePage);
  for (const [kind, list] of Object.entries(result)) assert.deepEqual(list, [], `${kind} en ${name} a ${width}`);
};
const text = () => page.locator('main').innerText();

// Se entra una sola vez y se cambia el ancho: el límite de intentos del servidor es real.
async function atEveryWidth(name) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 740 });
    await clean(name, width);
  }
}

test('el cliente ve sus citas, pagos y galerías, y nada ajeno', async () => {
  await open(360);
  await atEveryWidth('entrada');
  await signIn();
  await page.getByRole('heading', { name: 'Hola, Valentina Prueba' }).waitFor();

  const shown = await text();
  for (const expected of ['Sesión de Valentina Prueba', '11:00', 'Estudio central', 'mayo', '$150.000', '$50.000', '$100.000', 'Galería de Valentina Prueba']) {
    assert.ok(shown.includes(expected), `falta «${expected}»`);
  }
  assert.ok(!shown.includes('Otra Persona') && !shown.includes('999.000'), 'se ven datos ajenos');
  await atEveryWidth('mi-area');
});

test('pedir una contraseña nueva se entiende', async () => {
  await open(360);
  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
  await page.getByLabel('Correo').fill('valentina@example.test');
  await page.getByRole('button', { name: 'Enviarme el enlace' }).click();

  // El servidor de ejemplo no tiene correo: debe decirlo y ofrecer el camino.
  await page.getByRole('alert').filter({ hasText: 'Escribe al estudio' }).waitFor();
  await atEveryWidth('recuperar');
  await page.getByRole('button', { name: 'Volver a iniciar sesión' }).click();
  await page.getByRole('button', { name: 'Iniciar sesión' }).waitFor();
});

test('una contraseña equivocada no entra', async () => {
  await open(375);
  await signIn('clave-equivocada');
  await page.getByRole('alert').filter({ hasText: 'incorrectos' }).waitFor();
});

test('la sesión sigue al recargar y termina al salir', async () => {
  await open(375);
  await signIn();
  await page.getByRole('heading', { name: 'Hola, Valentina Prueba' }).waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'Hola, Valentina Prueba' }).waitFor();
  await page.getByRole('button', { name: 'Salir' }).click();
  await page.getByRole('button', { name: 'Iniciar sesión' }).waitFor();
});

test('un enlace de recuperación vencido lo explica', async () => {
  await open(375, '/cliente#restablecer=1:1:firma-falsa');
  await page.getByLabel('Contraseña nueva').fill('clave-nueva-456');
  await page.getByLabel('Repite la contraseña').fill('clave-distinta-456');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await page.getByText('Las dos contraseñas no son iguales').waitFor();
  await page.getByLabel('Repite la contraseña').fill('clave-nueva-456');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await page.getByRole('alert').filter({ hasText: 'venció' }).waitFor();
  await clean('enlace-vencido', 375);
});
