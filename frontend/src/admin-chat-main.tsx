import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AdminPage } from './pages/AdminPage';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { SiteTheme } from './ui/SiteTheme';
import './index.css';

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
