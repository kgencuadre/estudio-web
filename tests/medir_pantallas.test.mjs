// Ejecutar: node --test tests/medir_pantallas.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { launchBrowser } from '../scripts/medidas/navegador.mjs';
import { measurePage } from '../scripts/medidas/medir.mjs';

let browser;
let page;
before(async () => {
  browser = await launchBrowser();
  page = await browser.newPage({ viewport: { width: 375, height: 700 } });
});
after(async () => { await browser.close(); });

async function measure(body) {
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font-size:16px}button{width:48px;height:48px}</style>${body}`);
  return page.evaluate(measurePage);
}

test('cuenta un elemento que se sale por la derecha', async () => {
  const result = await measure('<div style="width:500px">ancho</div>');
  assert.equal(result.overflows.length, 1);
});

test('no cuenta lo que se desplaza dentro de su propia caja', async () => {
  const result = await measure('<div style="overflow-x:auto"><div style="width:900px">tabla</div></div>');
  assert.equal(result.overflows.length, 0);
});

test('no cuenta lo escondido fuera de la pantalla', async () => {
  const result = await measure('<nav style="position:fixed;left:-300px;width:200px"><button>Uno</button></nav>');
  assert.equal(result.overflows.length, 0);
  assert.equal(result.smallButtons.length, 0);
});

test('cuenta botones de menos de 44 px', async () => {
  const result = await measure('<button style="width:30px;height:30px">A</button><button>B</button>');
  assert.equal(result.smallButtons.length, 1);
});

test('cuenta letra de menos de 12 px', async () => {
  const result = await measure('<p style="font-size:11px">chica</p><p>normal</p>');
  assert.equal(result.smallText.length, 1);
});

test('cuenta botones sin nombre', async () => {
  const result = await measure('<button><svg></svg></button><button aria-label="Cerrar">x</button><button title="Borrar"></button><a role="button" href="#" style="display:block;width:48px;height:48px"></a>');
  assert.equal(result.unnamedButtons.length, 2);
});
