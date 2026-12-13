import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { loadWords } from './lib/terms';
import './index.css';

// Sin esto la pantalla sin conexión solo existiría para quien activó los avisos.
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/service-worker.js').catch((error) => console.error('Service worker', error));
}

// La app se importa después: hay textos fijos que se arman al cargar cada módulo.
void loadWords().then(() => import('./App')).then(({ default: App }) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppErrorBoundary><App /></AppErrorBoundary>
    </StrictMode>
  );
});
