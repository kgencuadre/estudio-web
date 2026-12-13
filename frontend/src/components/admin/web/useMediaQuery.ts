import { useEffect, useState } from 'react';

export function useMediaQuery(consulta: string): boolean {
  const [cumple, setCumple] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const lista = window.matchMedia(consulta);
    const cambiar = () => setCumple(lista.matches);
    cambiar();
    lista.addEventListener('change', cambiar);
    return () => lista.removeEventListener('change', cambiar);
  }, [consulta]);
  return cumple;
}
