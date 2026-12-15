/** Módulos del rubro que están encendidos. Llegan junto con las palabras (lib/terms.ts). */
export type Module = 'galerias' | 'blog' | 'agenda' | 'pedidos' | 'portal' | 'tablero';

const CACHE_KEY = 'rubro-modules';

let current: Partial<Record<Module, boolean>> = (() => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Partial<Record<Module, boolean>>;
  } catch {
    return {};
  }
})();

/** Sin noticia del servidor, encendido: el propio servidor cierra lo apagado. */
export const on = (module: Module) => current[module] !== false;

export function setModules(modules: Partial<Record<Module, boolean>>): void {
  current = modules;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(modules));
  } catch (error) {
    console.warn('No se pudieron guardar los módulos del negocio.', error);
  }
}
