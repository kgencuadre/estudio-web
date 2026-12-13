import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AdminPage } from './pages/AdminPage';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <BrowserRouter>
        <AdminPage standaloneChat />
      </BrowserRouter>
    </AppErrorBoundary>
  </React.StrictMode>,
);
