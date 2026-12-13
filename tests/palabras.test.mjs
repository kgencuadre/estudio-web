// Las palabras del rubro en la web: mismo formato que backend/services/terms.py.
// Uso: node --test tests/palabras.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fill, setWords, t } from '../frontend/src/lib/terms.ts';

const word = (singular, plural, gender) => ({ singular, plural, gender });
const SALON = {
  cliente: word('clienta', 'clientas', 'f'), cita: word('hora', 'horas', 'f'),
  servicio: word('tratamiento', 'tratamientos', 'm'), negocio: word('peluquería', 'peluquerías', 'f'),
  entrega: word('ficha', 'fichas', 'f'),
};

test('rellena género, número y mayúscula', () => {
  assert.equal(fill('{El|La cita} quedó {agendado|agendada:cita}.', SALON), 'La hora quedó agendada.');
  assert.equal(fill('{Citas} y {servicios}', SALON), 'Horas y tratamientos');
  assert.equal(fill('Hola {name}, {del|de la negocio}', SALON), 'Hola {name}, de la peluquería');
});

test('t usa las palabras cargadas', () => {
  setWords(SALON);
  assert.equal(t('Nuevo {servicio}'), 'Nuevo tratamiento');
});
