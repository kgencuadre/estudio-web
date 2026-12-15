// P019: contraste de la base de diseño. Ejecutar: node --test tests/tema.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { brandTokens, contrast, SURFACES } from '../frontend/src/ui/brand.ts';
import { TEXT_PAIRS, CONTROL_PAIRS } from '../frontend/src/ui/pairs.ts';

const CSS = readFileSync(new URL('../frontend/src/ui/tokens.css', import.meta.url), 'utf8');
const BRANDS = ['#fbbf24', '#1d4ed8', '#000000', '#ffffff', '#ff0000', '#00ff00', '#777777', '#7f1d1d'];

function themeColors(selector) {
  const start = CSS.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `falta el bloque ${selector}`);
  const block = CSS.slice(start, CSS.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/--ui-([\w-]+):\s*(#[0-9a-f]{6})\s*;/g)].map((m) => [m[1], m[2]]));
}

const THEMES = Object.fromEntries(
  ['dark', 'light', 'instagram', 'facebook'].map((name) => [name, themeColors(`[data-theme='${name}']`)]),
);

test('el contraste se calcula como en WCAG', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#777777', '#777777'), 1);
  assert.equal(contrast('#000', '#fff'), 21, 'la hoja compilada abrevia los colores');
});

for (const [theme, colors] of Object.entries(THEMES)) {
  test(`tema ${theme}: todo texto llega a 4,5:1 y los bordes de control a 3:1`, () => {
    for (const [pairs, minimum] of [[TEXT_PAIRS, 4.5], [CONTROL_PAIRS, 3]]) {
      for (const [front, back] of pairs) {
        const ratio = contrast(colors[front], colors[back]);
        assert.ok(ratio >= minimum, `${front} sobre ${back}: ${ratio.toFixed(2)}`);
      }
    }
  });

  test(`tema ${theme}: cualquier color de marca queda legible`, () => {
    assert.deepEqual(SURFACES[theme], [colors.bg, colors.surface, colors['surface-2']]);
    for (const brand of BRANDS) {
      const tokens = brandTokens(brand, theme);
      assert.ok(contrast(tokens.onBrand, tokens.brand) >= 4.5, `sobre ${brand}`);
      for (const back of SURFACES[theme]) {
        assert.ok(contrast(tokens.brandText, back) >= 4.5, `texto de marca ${brand} sobre ${back}`);
      }
    }
  });
}

test('Instagram y Facebook llevan su azul propio, sin importar el color de marca', () => {
  for (const theme of ['instagram', 'facebook']) {
    assert.equal(brandTokens('#ff0000', theme).brand, brandTokens(undefined, theme).brand);
    assert.notEqual(brandTokens(undefined, theme).brand, '#fbbf24');
  }
});

test('un color inválido usa el de siempre', () => {
  assert.equal(brandTokens('rojo', 'dark').brand, '#fbbf24');
  assert.equal(brandTokens(undefined, 'light').brand, '#fbbf24');
});
