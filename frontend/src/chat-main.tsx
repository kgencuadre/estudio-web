import React from 'react';
import { createRoot } from 'react-dom/client';
import { loadWords } from './lib/terms';
import './index.css';

void loadWords().then(() => import('./pages/ChatPage')).then(({ ChatPage }) => {
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ChatPage />
    </React.StrictMode>,
  );
});
