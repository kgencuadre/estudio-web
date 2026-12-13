import { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import type { PublicStudio } from './PublicPage';

export function usePublicStudio(): PublicStudio | null {
  const [studio, setStudio] = useState<PublicStudio | null>(null);
  useEffect(() => {
    let live = true;
    apiFetch<PublicStudio>('/api/studio')
      .then((data) => { if (live) setStudio(data); })
      .catch((error) => console.warn('No se pudieron cargar los datos del estudio.', error));
    return () => { live = false; };
  }, []);
  return studio;
}
