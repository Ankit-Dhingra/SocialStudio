// Sign-in and access states around the admin app: signed out → Clerk sign-in; not the owner → "not available";
// owner without two-factor sign-in → how to fix it; owner with 2FA → the admin app.
import React, { useEffect, useState } from 'react';
import { ClerkProvider, SignIn, useAuth, useClerk, UserButton } from '@clerk/react';
import { ShieldAlert } from 'lucide-react';
import { adminFetch, registerTokenGetter } from './admin-api.js';
import { AdminApp } from './AdminApp.jsx';

const appearance = {
  variables: {
    colorPrimary: '#fafafa', colorPrimaryForeground: '#09090b', colorBackground: '#0c0c0e', colorForeground: '#fafafa',
    colorMutedForeground: '#a1a1aa', colorInput: '#141417', colorInputForeground: '#fafafa', colorNeutral: '#fafafa',
    fontFamily: 'var(--font-sans)', borderRadius: '0.7rem',
  },
};

function Screen({ children }) {
  return <main className="ad-screen"><div className="ad-screen-card">{children}</div></main>;
}

function Access() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { signOut } = useClerk();
  const [state, setState] = useState({ status: 'checking' });
  registerTokenGetter(getToken);

  useEffect(() => {
    if (!isSignedIn) return;
    let live = true;
    setState({ status: 'checking' });
    adminFetch('/me')
      .then(me => live && setState({ status: 'ok', me }))
      .catch(error => live && setState({ status: error.code === 'needs-2fa' ? 'needs-2fa' : error.status === 404 ? 'hidden' : 'error', message: error.message }));
    return () => { live = false; };
  }, [isSignedIn, userId]);

  if (!isLoaded) return <Screen><p className="ad-muted">Loading…</p></Screen>;
  if (!isSignedIn) {
    return <main className="ad-screen"><div className="ad-signin">
      <div className="ad-brand"><span className="ad-logo"><svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2.6 L13.4 8 L5 13.4 Z" fill="#09090b" stroke="#09090b" strokeWidth="1.2" strokeLinejoin="round" /></svg></span>DYC Studio <b>Admin</b></div>
      <SignIn routing="hash" />
    </div></main>;
  }
  if (state.status === 'checking') return <Screen><p className="ad-muted">Checking access…</p></Screen>;
  if (state.status === 'hidden') {
    return <Screen>
      <h1>Page not found</h1>
      <p className="ad-muted">There's nothing here for this account.</p>
      <div className="ad-row"><a className="ad-btn" href="/">Go to DYC Studio</a><button className="ad-btn ad-btn-ghost" onClick={() => signOut({ redirectUrl: '/admin' })}>Sign out</button></div>
    </Screen>;
  }
  if (state.status === 'needs-2fa') {
    return <Screen>
      <ShieldAlert size={28} className="ad-warn" />
      <h1>Two-factor sign-in needed</h1>
      <p className="ad-muted">Admin opens only when you sign in with two-factor authentication. This session didn't use it.</p>
      <ol className="ad-steps">
        <li>Open your account (picture on the right) → <b>Security</b>, and make sure two-step verification is on.</li>
        <li>Sign out, then sign in again and enter the code from your authenticator app.</li>
      </ol>
      <div className="ad-row"><button className="ad-btn" onClick={() => signOut({ redirectUrl: '/admin' })}>Sign out and sign in again</button><UserButton /></div>
    </Screen>;
  }
  if (state.status === 'error') {
    return <Screen><h1>Admin is unavailable</h1><p className="ad-muted">{state.message}</p>
      <button className="ad-btn" onClick={() => window.location.reload()}>Try again</button></Screen>;
  }
  return <AdminApp me={state.me} />;
}

export function AdminShell() {
  const [key, setKey] = useState(import.meta.env.CLERK_PUBLISHABLE_KEY || null);
  useEffect(() => {
    if (key !== null) return;
    fetch('/api/auth-config').then(r => r.ok ? r.json() : Promise.reject()).then(c => setKey(c.publishableKey || '')).catch(() => setKey(''));
  }, [key]);
  if (key === null) return <Screen><p className="ad-muted">Loading…</p></Screen>;
  if (!key) return <Screen><p>Sign-in is unavailable.</p></Screen>;
  return <ClerkProvider publishableKey={key} appearance={appearance} afterSignOutUrl="/admin">
    <Access />
  </ClerkProvider>;
}
