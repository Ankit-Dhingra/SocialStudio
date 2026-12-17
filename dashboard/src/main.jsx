// Dashboard entry: auth shell (landing page and sign-in) around the studio.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { AuthShell } from './app/AuthShell.jsx';
import { Studio } from './app/Studio.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { reportError } from './lib/monitoring.js';

window.addEventListener('error', event => reportError(event.error ?? event.message));
window.addEventListener('unhandledrejection', event => reportError(event.reason));

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <AuthShell Studio={Studio} />
  </ErrorBoundary>
);
