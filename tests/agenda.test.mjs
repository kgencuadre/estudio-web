// La agenda desde el celular: vistas, choques de hora, mover una cita y horario de atención.
// Uso: node --test tests/agenda.test.mjs   (necesita frontend/dist al día)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };
let server;
let browser;

const ymd = (offset) => {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
};
const api = async (path, method = 'GET', body) => {
  const response = await fetch(`${server.url}/api/admin${path}`, {
    method, headers: { Authorization: `Bearer ${server.token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
};
const block = (title, date, time) => api('/appointments', 'POST', { title, date, time, is_personal: true });

before(async () => {
  server = await startSampleServer(fileURLToPath(new URL('..', import.meta.url)));
  browser = await launchBrowser();
  assert.equal((await block('Retoque en el estudio', ymd(1), '09:00')).status, 200);
});
after(async () => {
  await browser?.close();
  await server?.stop();
});

async function open(width = 375) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`${server.url}/admin?tab=agenda`, { waitUntil: 'networkidle' });
  return page;
}
const views = (page) => page.getByRole('group', { name: 'Vista de agenda' });
const show = (page, name) => views(page).getByRole('button', { name, exact: true }).click();
const dialog = (page) => page.getByRole('dialog', { name: /Sesión/ });

test('dos citas a la misma hora avisan antes de guardar', async () => {
  const page = await open();
  await page.getByRole('button', { name: 'Bloqueo personal' }).click();
  await dialog(page).getByPlaceholder(/Título/).fill('Dentista');
  await dialog(page).getByLabel('Fecha').fill(ymd(1));
  await dialog(page).getByLabel('Hora').fill('09:30');
  await dialog(page).getByRole('alert').getByText(/Choca con «Retoque en el estudio» \(09:00 a 10:00\)/).waitFor();
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await dialog(page).getByLabel('Hora').fill('10:00');
  assert.equal(await dialog(page).getByRole('alert').count(), 0);
  await page.context().close();
});

test('mover una cita a otra hora', async () => {
  const page = await open();
  await show(page, 'Semana');
  await page.getByRole('button', { name: /Retoque en el estudio/ }).first().click();
  await dialog(page).getByLabel('Hora').fill('18:00');
  await dialog(page).getByRole('button', { name: 'Actualizar Sesión' }).click();
  await dialog(page).waitFor({ state: 'detached' });
  const moved = (await api('/appointments')).data.find((a) => a.title === 'Retoque en el estudio');
  assert.equal(moved.time, '18:00');
  await page.context().close();
});

test('día, semana y mes pasan el medidor', async () => {
  for (const width of [360, 375, 768, 1280]) {
    const page = await open(width);
    for (const name of ['Día', 'Semana', 'Mes']) {
      await show(page, name);
      assert.deepEqual(await page.evaluate(measurePage), CLEAN, `${name} a ${width}`);
    }
    for (const rango of ['year', 'all']) {
      await page.getByRole('combobox', { name: 'Rango de agenda' }).selectOption(rango);
      assert.deepEqual(await page.evaluate(measurePage), CLEAN, `${rango} a ${width}`);
    }
    await views(page).waitFor();
    await page.getByRole('button', { name: 'Lista' }).click();
    assert.deepEqual(await page.evaluate(measurePage), CLEAN, `lista a ${width}`);
    await page.context().close();
  }
});

test('el horario y los días bloqueados se cambian desde la agenda', async () => {
  const page = await open();
  const open_ = () => page.getByRole('button', { name: 'Horario de atención' }).click();
  const hours = page.getByRole('region', { name: 'Horario de atención' });
  await open_();
  await hours.getByLabel('Horas que se ofrecen').fill('11:00, 16:00');
  await hours.getByLabel('Domingo').uncheck();
  await hours.getByLabel('Bloquear un día').fill(ymd(3));
  await hours.getByRole('button', { name: 'Bloquear', exact: true }).click();
  assert.deepEqual(await page.evaluate(measurePage), CLEAN);
  await hours.getByRole('button', { name: 'Guardar horario' }).click();
  await page.getByText('Horario guardado').waitFor();
  const saved = (await api('/site-settings')).data;
  assert.equal(saved.booking_times, '11:00, 16:00');
  assert.equal(saved.booking_weekdays, '1,2,3,4,5,6');
  assert.equal(saved.booking_blocked_dates, ymd(3));
  await page.getByRole('button', { name: 'Bloqueo personal' }).click();
  await dialog(page).getByLabel('Fecha').fill(ymd(3));
  await dialog(page).getByRole('alert').getByText(/día bloqueado/).waitFor();
  await page.context().close();
});
