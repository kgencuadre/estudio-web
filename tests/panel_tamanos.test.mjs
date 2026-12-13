// El panel está partido por módulos: ningún archivo de la web supera las 500 líneas.
// Uso: node --test tests/panel_tamanos.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SOURCE = fileURLToPath(new URL('../frontend/src', import.meta.url));
const MAX_LINES = 500;

const sourceFiles = (folder) => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
  const path = join(folder, entry.name);
  if (entry.isDirectory()) return sourceFiles(path);
  return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
});

test('ningún archivo de la web supera las 500 líneas', () => {
  const long = sourceFiles(SOURCE)
    .map((path) => [relative(SOURCE, path), readFileSync(path, 'utf8').split('\n').length - 1])
    .filter(([, lines]) => lines > MAX_LINES);
  assert.deepEqual(long, []);
});
