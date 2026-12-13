#!/usr/bin/env node
// Recorre las pantallas con datos inventados, cuenta fallos visuales y guarda capturas y láminas.
// Uso: node scripts/medir_pantallas.mjs [carpeta de salida] (por defecto docs/informes/pantallas)
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './medidas/navegador.mjs';
import { measurePage } from './medidas/medir.mjs';
import { saveContactSheet } from './medidas/lamina.mjs';
import { SCREENS, WIDTHS } from './medidas/pantallas.mjs';
import { startSampleServer } from './medidas/servidor.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = resolve(process.argv[2] || join(ROOT, 'docs/informes/pantallas'));
const HEIGHTS = { 360: 740, 375: 812, 768: 1024, 1280: 800 };
const METRICS = ['overflows', 'smallButtons', 'smallText', 'unnamedButtons'];
const HEADERS = ['desbordes', 'botones < 44', 'letra < 12', 'sin nombre'];
const SETTLE_MS = 600;

async function measureScreen(context, baseUrl, screen, width) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.goto(baseUrl + screen.path, { waitUntil: 'networkidle', timeout: 20000 });
    if (screen.open) await screen.open(page);
    await page.waitForTimeout(SETTLE_MS);
    const result = await page.evaluate(measurePage);
    const file = `${screen.name}-${width}.png`;
    await page.screenshot({ path: join(OUTPUT, file), fullPage: true });
    return { screen: screen.name, width, file, errors, ...result };
  } finally {
    await page.close();
  }
}

async function measureWidth(browser, server, width) {
  const viewport = { width, height: HEIGHTS[width] };
  const options = { viewport, isMobile: width < 768, hasTouch: width < 1280, reducedMotion: 'reduce', serviceWorkers: 'block' };
  const visitor = await browser.newContext(options);
  const owner = await browser.newContext(options);
  await owner.addInitScript((token) => localStorage.setItem('studio_admin_token', token), server.token);
  const results = [];
  for (const screen of SCREENS) {
    const context = screen.panel ? owner : visitor;
    results.push(await measureScreen(context, server.url, screen, width));
  }
  await visitor.close();
  await owner.close();
  return results;
}

function buildTable(results) {
  const count = (rows, key) => rows.reduce((sum, row) => sum + row[key].length, 0);
  const line = (label, rows) => `| ${label} | ${METRICS.map((key) => count(rows, key)).join(' | ')} |`;
  const table = (title, labels, filter) => [
    `| ${title} | ${HEADERS.join(' | ')} |`, `|---|${'---:|'.repeat(HEADERS.length)}`,
    ...labels.map((label) => line(label, results.filter((row) => filter(row, label)))),
  ].join('\n');
  const broken = results.filter((row) => row.errors.length).map((row) => `- ${row.screen} ${row.width}: ${row.errors[0]}`);
  return [
    '# Medición de pantallas', '', `${SCREENS.length} pantallas × ${WIDTHS.length} anchos, datos inventados.`, '',
    table('Ancho', WIDTHS, (row, width) => row.width === width), '',
    table('Pantalla (suma de los 4 anchos)', SCREENS.map((s) => s.name), (row, name) => row.screen === name), '',
    line('**Total**', results).replace(/^\| \*\*Total\*\* \|/, `**Total** (${HEADERS.join(' · ')}):`), '',
    '## Errores de JavaScript', '', broken.join('\n') || 'Ninguno.', '',
  ].join('\n');
}

async function main() {
  await rm(OUTPUT, { recursive: true, force: true });
  await mkdir(OUTPUT, { recursive: true });
  const server = await startSampleServer(ROOT);
  const browser = await launchBrowser();
  try {
    const results = [];
    for (const width of WIDTHS) results.push(...await measureWidth(browser, server, width));
    for (const width of WIDTHS) {
      await saveContactSheet(browser, OUTPUT, `lamina-${width}.png`, results.filter((row) => row.width === width));
    }
    const table = buildTable(results);
    await writeFile(join(OUTPUT, 'tabla.md'), table);
    await writeFile(join(OUTPUT, 'detalle.json'), JSON.stringify(results, null, 1));
    console.log(table);
  } finally {
    await browser.close();
    await server.stop();
  }
}

await main();
