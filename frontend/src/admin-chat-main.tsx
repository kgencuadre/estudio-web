import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { loadWords } from './lib/terms';
import './index.css';

void loadWords()
  .then(() => Promise.all([import('./pages/AdminPage'), import('./ui/SiteTheme')]))
  .then(([{ AdminPage }, { SiteTheme }]) => {
    createRoot(document.getElementById('root')!).render(
      <React.StrictMode>
        <AppErrorBoundary>
          <BrowserRouter>
            <SiteTheme />
            <AdminPage standaloneChat />
          </BrowserRouter>
        </AppErrorBoundary>
      </React.StrictMode>,
    );
  });
