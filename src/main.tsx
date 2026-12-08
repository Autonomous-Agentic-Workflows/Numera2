import React from 'react';
import ReactDOM from 'react-dom/client';
import '@/styles/index.css';
import App from '@/App';
import ErrorBoundary from '@/components/layout/ErrorBoundary';
import { initAppCheck } from '@/config/firebase';
import { ensureFirebaseUser } from '@/services/authService';

initAppCheck();
void ensureFirebaseUser();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);