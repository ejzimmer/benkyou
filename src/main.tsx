import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import { App } from './App';
import { AuthProvider } from './lib/auth/AuthContext';
import { warmFirebaseClients } from './lib/firebase';
import { CardSyncProvider } from './features/cardSync/CardSyncContext';

warmFirebaseClients();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <CardSyncProvider>
          <App />
        </CardSyncProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
