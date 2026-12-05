import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, UserButton } from '@clerk/react';
import { Zap } from 'lucide-react';
import { pipelineFetch, registerPipelineTokenGetter } from './pipeline-api.js';

const appearance = {
  variables: {
    colorPrimary: '#fafafa',
    colorPrimaryForeground: '#09090b',
    colorBackground: '#09090b',
    colorForeground: '#fafafa',
    colorMutedForeground: '#a1a1aa',
    colorInput: '#18181b',
    colorInputForeground: '#fafafa',
    colorNeutral: '#fafafa',
    fontFamily: 'var(--font-sans)',
    borderRadius: '0.5rem',
  },
  elements: { cardBox: { border: '1px solid var(--border)' } },
};

function AccessScreen({ children }) {
  return <main className="auth-screen">
    <div className="auth-brand"><span className="sidebar-logo"><Zap size={16} fill="#09090b" /></span>SocialStudio</div>
    {children}
  </main>;
}

function SignedInStudio({ Studio, getToken }) {
  const [account, setAccount] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const { signOut } = useClerk();
  useLayoutEffect(() => registerPipelineTokenGetter(getToken), [getToken]);
  useEffect(() => {
    const controller = new AbortController();
    pipelineFetch('/api/account', { signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not open your workspace.');
        if (!controller.signal.aborted) setAccount(data);
      })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [attempt, getToken]);

  if (error) return <AccessScreen><section className="auth-status">
    <p role="alert">{error}</p>
    <div className="auth-actions">
      <button className="btn btn-primary" onClick={() => { setError(null); setAttempt(value => value + 1); }}>Try again</button>
      <button className="btn btn-secondary" onClick={() => void signOut({ redirectUrl: '/sign-in' })}>Sign out</button>
    </div>
  </section></AccessScreen>;
  if (!account) return <AccessScreen><p role="status">Opening your workspace…</p></AccessScreen>;
  return <Studio key={account.id} userId={account.id} accountControls={<UserButton />} />;
}

function StudioAccess({ Studio }) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  if (!isLoaded) return <AccessScreen><p role="status">Loading SocialStudio…</p></AccessScreen>;
  if (isSignedIn) return <SignedInStudio key={userId} Studio={Studio} getToken={getToken} />;
  const signUp = window.location.pathname.replace(/\/$/, '') === '/sign-up';
  return <AccessScreen>{signUp
    ? <SignUp routing="hash" signInUrl="/sign-in" forceRedirectUrl="/" signInForceRedirectUrl="/" />
    : <SignIn routing="hash" signUpUrl="/sign-up" forceRedirectUrl="/" signUpForceRedirectUrl="/" />}
  </AccessScreen>;
}

export function AuthShell({ Studio }) {
  const [key, setKey] = useState(import.meta.env.CLERK_PUBLISHABLE_KEY || null);
  useEffect(() => {
    if (key !== null) return;
    const controller = new AbortController();
    fetch('/api/auth-config', { signal: controller.signal })
      .then(response => response.ok ? response.json() : Promise.reject())
      .then(config => setKey(config.publishableKey || ''))
      .catch(() => { if (!controller.signal.aborted) setKey(''); });
    return () => controller.abort();
  }, [key]);
  if (key === null) return <AccessScreen><p role="status">Loading SocialStudio…</p></AccessScreen>;
  if (!key) return <AccessScreen><p role="alert">SocialStudio sign-in is unavailable.</p></AccessScreen>;
  return <ClerkProvider publishableKey={key} appearance={appearance} afterSignOutUrl="/sign-in">
    <StudioAccess Studio={Studio} />
  </ClerkProvider>;
}
