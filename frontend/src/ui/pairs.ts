/** Parejas [delante, fondo] que la base de diseño garantiza. Se miden en pruebas y en /muestra. */
const BACKGROUNDS = ['bg', 'surface', 'surface-2'];
const TEXTS = ['text', 'muted', 'danger', 'success'];

export const TEXT_PAIRS: [string, string][] = [
  ...TEXTS.flatMap((front) => BACKGROUNDS.map((back): [string, string] => [front, back])),
  ['on-danger', 'danger'],
  ['on-success', 'success'],
];

export const CONTROL_PAIRS: [string, string][] = BACKGROUNDS.map((back): [string, string] => ['border-strong', back]);
