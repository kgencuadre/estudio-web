/** Palabras del rubro. Mismo formato que backend/services/terms.py:
 *  «{cita}», «{Citas}», «{el|la cita}» (elige por género y añade la palabra),
 *  «{agendado|agendada:cita}» (solo elige). Lo demás queda igual. */
export type Word = { singular: string; plural: string; gender: 'm' | 'f' };
export type Words = Record<string, Word>;

import { setModules } from './modules.ts';

const CACHE_KEY = 'rubro-words';
const WAIT_MS = 1500;
const GENERIC: Words = {
  cliente: { singular: 'cliente', plural: 'clientes', gender: 'm' },
  cita: { singular: 'cita', plural: 'citas', gender: 'f' },
  servicio: { singular: 'servicio', plural: 'servicios', gender: 'm' },
  negocio: { singular: 'negocio', plural: 'negocios', gender: 'm' },
  entrega: { singular: 'entrega', plural: 'entregas', gender: 'f' },
};
const TOKEN = /\{(?:([^{}|:]+)\|([^{}|:]+?)([ :]))?([A-Za-z]+)\}/g;

let current: Words = GENERIC;

export function fill(text: string, words: Words = current): string {
  return text.replace(TOKEN, (token, male: string | undefined, female: string, separator: string, name: string) => {
    let key = name.toLowerCase();
    const plural = !(key in words);
    if (plural) key = key.replace(/s$/, '');
    const word = words[key];
    if (!word) return token;
    const choice = male ? (word.gender === 'f' ? female : male) : '';
    if (separator === ':') return choice;
    let noun = plural ? word.plural : word.singular;
    if (name[0] !== name[0].toLowerCase()) noun = noun.charAt(0).toUpperCase() + noun.slice(1);
    return choice ? `${choice} ${noun}` : noun;
  });
}

export const t = (text: string) => fill(text);

export function setWords(words: Words): void {
  current = { ...GENERIC, ...words };
}

function cached(): Words | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as Words | null;
  } catch {
    return null;
  }
}

async function fetchWords(): Promise<void> {
  const response = await fetch('/api/studio', { signal: AbortSignal.timeout(WAIT_MS * 4) });
  if (!response.ok) throw new Error(`/api/studio respondió ${response.status}`);
  const content = (await response.json())?.content;
  if (content?.modules) setModules(content.modules);
  const words = content?.words as Words | undefined;
  if (!words) return;
  setWords(words);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(words));
  } catch (error) {
    console.warn('No se pudieron guardar las palabras del negocio.', error);
  }
}

/** Antes de dibujar: usa lo guardado; la primera vez espera un poco al servidor. */
export async function loadWords(): Promise<void> {
  const saved = cached();
  if (saved) setWords(saved);
  const refresh = fetchWords().catch((error) => console.warn('No se cargaron las palabras del negocio.', error));
  if (!saved) await Promise.race([refresh, new Promise((resolve) => setTimeout(resolve, WAIT_MS))]);
}
