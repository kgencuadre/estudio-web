// P114: recorrido completo automático (visitante pregunta -> reserva -> se atiende -> cita -> cobro -> galería -> opinión)
// en 375 y 1280 px. Uso: node --test tests/e2e/recorrido_completo.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../../scripts/medidas/navegador.mjs';
import { measurePage } from '../../scripts/medidas/medir.mjs';
import { startSampleServer } from '../../scripts/medidas/servidor.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };

let server;
let browser;
let flow = {};

async function api(path, options = {}, auth = true) {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth) headers.set('Authorization', `Bearer ${server.token}`);
  const resp = await fetch(`${server.url}${path}`, { ...options, headers });
  if (!resp.ok) {
    throw new Error(`${path} -> ${resp.status}: ${await resp.text()}`);
  }
  return resp.json();
}

before(async () => {
  server = await startSampleServer(ROOT);
  browser = await launchBrowser();

  // 1. Visitante pregunta por el chat web
  const sess = await api('/api/chat/session', { method: 'POST' }, false);
  const chatResp = await api('/api/chat', {
    method: 'POST',
    body: JSON.stringify({
      session_id: sess.session_id,
      name: 'Camila Vega',
      phone: '+56988887777',
      message: 'Hola, ¿tienen disponibilidad este sábado?',
    }),
  }, false);
  assert.ok(chatResp.reply, 'El chat debe responder al visitante');

  // 2. Visitante envía reserva pública
  const pkgs = await api('/api/packages', {}, false);
  assert.ok(pkgs.length > 0, 'Debe haber al menos un paquete');
  const booking = await api('/api/bookings', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Camila Vega',
      phone: '+56988887777',
      email: 'camila@ejemplo.cl',
      package_id: pkgs[0].id,
      preferred_date: '2026-12-26',
      preferred_time: '11:00',
      message: 'Sesión familiar',
    }),
  }, false);
  assert.ok(booking.id, 'La reserva debe crearse');

  // 3. Se atiende en bandeja (admin responde)
  const threads = await api('/api/admin/conversations');
  const conv = threads[0];
  assert.ok(conv, 'La conversación debe aparecer en la bandeja');
  await api(`/api/admin/conversations/${conv.id}/reply`, {
    method: 'POST',
    body: JSON.stringify({ message: '¡Hola Camila! Sí, tenemos cupo el sábado a las 11:00.' }),
  });

  // 4. Se ubica el cliente creado por la reserva y se agenda cita
  const clients = await api('/api/admin/clients');
  const client = clients.find((c) => c.phone === '+56988887777') || clients[0];
  assert.ok(client, 'La reserva debe haber creado el cliente');
  await api('/api/admin/appointments', {
    method: 'POST',
    body: JSON.stringify({
      client_id: client.id,
      title: 'Sesión Camila Vega',
      date: '2026-12-26',
      start_time: '11:00',
      end_time: '12:00',
    }),
  });

  // 5. Cobro registrado
  const payment = await api(`/api/admin/clients/${client.id}/payments`, {
    method: 'POST',
    body: JSON.stringify({ amount: 120000, paid_on: '2026-12-15', method: 'transferencia' }),
  });
  assert.equal(payment.amount, 120000);

  // 6. Galería creada para el cliente
  const gallery = await api('/api/admin/galleries', {
    method: 'POST',
    body: JSON.stringify({
      client_id: client.id,
      title: 'Sesión Familia Vega',
      slug: 'sesion-familia-vega-e2e',
      is_public: true,
    }),
  });

  // 7. Opinión enviada y aprobada
  const review = await api('/api/reviews', {
    method: 'POST',
    body: JSON.stringify({
      author: 'Camila Vega',
      rating: 5,
      comment: 'Excelente atención y fotos preciosas.',
    }),
  }, false);
  await api(`/api/admin/reviews/${review.id}/approve`, { method: 'POST' });

  flow = { gallerySlug: gallery.slug };
});

after(async () => {
  await browser?.close();
  await server?.stop();
});

for (const width of [375, 1280]) {
  test(`recorrido completo sin fallos visuales en ${width}px`, async () => {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    await context.addInitScript((token) => {
      sessionStorage.setItem('studio_admin_token', token);
      localStorage.setItem('studio_admin_token', token);
    }, server.token);

    const page = await context.newPage();
    try {
      const urls = [
        `${server.url}/`,
        `${server.url}/chat`,
        `${server.url}/admin?tab=chats`,
        `${server.url}/admin?tab=agenda`,
        `${server.url}/admin?tab=payments`,
        `${server.url}/g/${flow.gallerySlug}`,
      ];
      for (const url of urls) {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(250);
        const m = await page.evaluate(measurePage);
        assert.deepEqual(m, CLEAN, `Fallo visual en ${url} (${width}px): ${JSON.stringify(m)}`);
      }
    } finally {
      await context.close();
    }
  });
}
