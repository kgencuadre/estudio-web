type Detector = { detect(text: string): Promise<{ detectedLanguage: string }[]> };
type Traductor = { translate(text: string): Promise<string> };

declare global {
  interface Window {
    LanguageDetector?: { create(): Promise<Detector> };
    Translator?: {
      availability?(options: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
      create(options: { sourceLanguage: string; targetLanguage: string }): Promise<Traductor>;
    };
  }
}

const TARGET = 'es';

/** Solo algunos navegadores de escritorio traen traductor propio; en los demás la opción no se ofrece. */
export const canTranslate = (): boolean => typeof window !== 'undefined' && 'Translator' in window && 'LanguageDetector' in window;

/** Traduce al español con el traductor del navegador: el texto no sale del equipo. */
export async function translateToSpanish(text: string): Promise<string> {
  if (!window.LanguageDetector || !window.Translator) throw new Error('Este navegador no trae traductor.');
  const [best] = await (await window.LanguageDetector.create()).detect(text);
  const source = best?.detectedLanguage;
  if (!source || source === 'und') throw new Error('No se pudo reconocer el idioma.');
  if (source === TARGET) throw new Error('El mensaje ya está en español.');
  const pair = { sourceLanguage: source, targetLanguage: TARGET };
  if ((await window.Translator.availability?.(pair)) === 'unavailable') throw new Error('Este navegador no puede traducir ese idioma.');
  try {
    return await (await window.Translator.create(pair)).translate(text);
  } catch {
    throw new Error('El traductor del navegador no pudo prepararse. Inténtalo otra vez.');
  }
}
