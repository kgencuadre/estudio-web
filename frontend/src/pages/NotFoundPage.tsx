import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PublicPage } from '../components/PublicPage';
import { usePublicStudio } from '../components/usePublicStudio';
import { buttonClass } from '../ui/Button';

export function NotFoundPage() {
  const studio = usePublicStudio();
  useEffect(() => {
    document.title = ['Página no encontrada', studio?.studio_name].filter(Boolean).join(' | ');
  }, [studio]);

  return (
    <PublicPage studio={studio} activePage="other">
      <p className="text-xs font-bold uppercase tracking-widest text-ui-brand-text">Error 404</p>
      <h1 className="mt-4 font-ui-display text-(length:--ui-text-2xl) text-balance">No encontramos esta página</h1>
      <p className="mt-4 max-w-xl text-ui-muted">Puede que la dirección esté mal escrita o que la página ya no exista.</p>
      <Link to="/" className={`${buttonClass('primary')} mt-8`}>Volver al inicio</Link>
    </PublicPage>
  );
}
