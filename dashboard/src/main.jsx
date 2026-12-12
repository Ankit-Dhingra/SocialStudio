// Dashboard entry: auth shell (landing page and sign-in) around the studio.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { AuthShell, SiteOnlyShell } from './app/AuthShell.jsx';
import { Studio } from './app/Studio.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { siteOnly } from './lib/site-mode.js';

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    {siteOnly ? <SiteOnlyShell /> : <AuthShell Studio={Studio} />}
  </ErrorBoundary>
);
