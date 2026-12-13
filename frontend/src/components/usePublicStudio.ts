import { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import type { PublicStudio } from './PublicPage';
import { useBorradorPrevio } from './useVistaPrevia';
import { t } from '../lib/terms';

export function usePublicStudio(): PublicStudio | null {
  const [studio, setStudio] = useState<PublicStudio | null>(null);
  useEffect(() => {
    let live = true;
    apiFetch<PublicStudio>('/api/studio')
      .then((data) => { if (live) setStudio(data); })
      .catch((error) => console.warn(t('No se pudieron cargar los datos {del|de la negocio}.'), error));
    return () => { live = false; };
  }, []);
  const borrador = useBorradorPrevio();
  return borrador && studio ? { ...studio, studio_name: borrador.studio_name, content: borrador } : studio;
}
