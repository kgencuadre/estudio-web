// P107t: recorrido visual completo de la versión 0.9 en 360, 375, 768 y 1280 px + capturas 375/1280.
// Uso: node --test tests/v09-recorrido.test.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';
import { startSampleServer } from '../scripts/medidas/servidor.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHOTS_DIR = join(ROOT, 'docs/informes/pantallas-0.9');
const CLEAN = { overflows: [], smallButtons: [], smallText: [], unnamedButtons: [] };

let server;
let browser;
let seeded;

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
  await mkdir(SHOTS_DIR, { recursive: true });
  server = await startSampleServer(ROOT);
  browser = await launchBrowser();

  // Cambiar a un rubro con pedidos y tablero encendidos o usar el existente + habilitar pedidos si aplica
  const pkgs = await api('/api/admin/packages');
  const pkg = pkgs[0];

  const cli = await api('/api/admin/clients', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Valeria Soto',
      phone: '+56912340000',
      email: 'valeria@ejemplo.cl',
      package_id: pkg.id,
      package_name: pkg.name,
      total_amount: 150000,
      amount_paid: 50000,
      session_date: '2025-01-10',
    }),
  });

  await api(`/api/admin/clients/${cli.id}/payments`, {
    method: 'POST',
    body: JSON.stringify({ amount: 50000, paid_on: '2026-12-10', method: 'transferencia' }),
  });

  await api(`/api/admin/clients/${cli.id}/portal-account`, {
    method: 'PUT',
    body: JSON.stringify({ email: 'valeria@ejemplo.cl', password: 'ClavePortal09!' }),
  });

  // Contrato
  const tpl = await api('/api/admin/contract-templates', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Acuerdo de Sesión',
      package_id: pkg.id,
      body: 'Entre {negocio} y {cliente}, se acuerda {servicio} para el {fecha} por {monto}. Entregables: {entregables}.',
    }),
  });
  const contract = await api('/api/admin/contracts', {
    method: 'POST',
    body: JSON.stringify({ template_id: tpl.id, client_id: cli.id, package_id: pkg.id }),
  });

  // Cuestionario
  const qTpl = await api('/api/admin/questionnaire-templates', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Preferencias Previas',
      package_id: pkg.id,
      fields: [
        { key: 'personas', label: '¿Cuántas personas participan?', type: 'number', required: true },
        { key: 'estilo', label: 'Estilo deseado', type: 'text', required: true },
      ],
    }),
  });
  const questionnaire = await api('/api/admin/questionnaires', {
    method: 'POST',
    body: JSON.stringify({ template_id: qTpl.id, client_id: cli.id }),
  });

  // Galería v2 con límite de favoritas
  const gal = await api('/api/admin/galleries', {
    method: 'POST',
    body: JSON.stringify({
      client_id: cli.id,
      title: 'Galería Valeria',
      included_favorites: 1,
      extra_photo_price: 8000,
      require_full_payment: true,
      watermark_text: 'MUESTRA',
    }),
  });

  // Gasto
  await api('/api/admin/expenses', {
    method: 'POST',
    body: JSON.stringify({
      description: 'Impresión de muestras',
      category: 'Producción',
      amount: 18000,
      expense_date: '2026-12-12',
      client_id: cli.id,
    }),
  });

  // Login portal cliente
  const portalAuth = await api('/api/client-portal/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'valeria@ejemplo.cl', password: 'ClavePortal09!' }),
  }, false);

  seeded = {
    contractToken: contract.token,
    questionnaireToken: questionnaire.token,
    gallerySlug: gal.slug,
    portalToken: portalAuth.token,
  };
});

after(async () => {
  await browser?.close();
  await server?.stop();
});

async function visitAndMeasure(path, width, { adminAuth = false, portalToken = '', shotName = '' } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    hasTouch: width < 1280,
    serviceWorkers: 'block',
  });
  if (adminAuth) {
    await context.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  }
  if (portalToken) {
    await context.addInitScript((token) => sessionStorage.setItem('kg_client_portal_token', token), portalToken);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  await page.goto(`${server.url}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const metrics = await page.evaluate(measurePage);
  if (shotName) {
    await page.screenshot({ path: join(SHOTS_DIR, shotName), fullPage: true });
  }
  await context.close();
  assert.deepEqual(metrics, CLEAN, `${path} en ${width}px falló listón visual: ${JSON.stringify(metrics)}`);
}

test('pantallas de 0.9 cumplen el listón visual en 360, 375, 768 y 1280 px', async () => {
  const screens = [
    { key: 'contrato', path: `/contrato/${seeded.contractToken}` },
    { key: 'cuestionario', path: `/cuestionario/${seeded.questionnaireToken}` },
    { key: 'galeria', path: `/cliente/galeria/${seeded.gallerySlug}` },
    { key: 'portal', path: '/cliente', portalToken: seeded.portalToken },
    { key: 'finanzas', path: '/admin?tab=estadisticas', adminAuth: true },
  ];

  for (const s of screens) {
    for (const width of [360, 375, 768, 1280]) {
      const shotName = width === 375 || width === 1280 ? `${s.key}-${width}.png` : '';
      await visitAndMeasure(s.path, width, {
        adminAuth: s.adminAuth,
        portalToken: s.portalToken,
        shotName,
      });
    }
  }
});
