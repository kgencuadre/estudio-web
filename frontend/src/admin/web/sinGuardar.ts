import { useEffect } from 'react';

let pendiente = false;

/** Marca que hay texto sin guardar: avisa al cerrar la página y al cambiar de sección. */
export function useAvisoSinGuardar(hayCambios: boolean): void {
  useEffect(() => {
    if (!hayCambios) return undefined;
    pendiente = true;
    const avisar = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => {
      pendiente = false;
      window.removeEventListener('beforeunload', avisar);
    };
  }, [hayCambios]);
}

export const puedeSalir = (): boolean => !pendiente || window.confirm('Tienes cambios sin guardar. ¿Salir y perderlos?');
