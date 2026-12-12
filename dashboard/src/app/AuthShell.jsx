import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, UserButton } from '@clerk/react';
import { ArrowLeft, Check, Zap } from 'lucide-react';
import { pipelineFetch, registerPipelineTokenGetter } from '../lib/pipeline-api.js';
import { Landing, Logo, PhoneVideo } from '../pages/Landing.jsx';
import { PublicPage, publicPaths } from '../pages/PublicPages.jsx';
import { peekPendingPlan } from '../lib/pending-plan.js';
import { DialogProvider } from '../components/AppDialog.jsx';

const appearance = {
  variables: {
    colorPrimary: '#fafafa',
    colorPrimaryForeground: '#09090b',
    colorBackground: '#0c0c0e',
    colorForeground: '#fafafa',
    colorMutedForeground: '#a1a1aa',
    colorInput: '#141417',
    colorInputForeground: '#fafafa',
    colorNeutral: '#fafafa',
    fontFamily: 'var(--font-sans)',
    borderRadius: '0.7rem',
  },
  // Class hooks styled in landing.css (.ss-clerk-*).
  elements: {
    rootBox: 'ss-clerk-root',
    cardBox: 'ss-clerk-card',
    card: 'ss-clerk-inner',
    headerTitle: 'ss-clerk-title',
    socialButtonsBlockButton: 'ss-clerk-social',
    formFieldInput: 'ss-clerk-input',
    formButtonPrimary: 'ss-clerk-primary',
    footer: 'ss-clerk-footer',
    footerActionLink: 'ss-clerk-footer-link',
  },
};

const route = () => window.location.pathname.replace(/\/+$/, '') || '/';

/** Split-screen sign-in / sign-up: brand + demo on the left, the Clerk card on the right. */
function AuthPage({ mode }) {
  useEffect(() => { document.title = mode === 'sign-up' ? 'Start your free trial — SocialStudio' : 'Sign in — SocialStudio'; }, [mode]);
  return (
    <div className="auth-split">
      <aside className="auth-side">
        <div className="lp-hero-bg" aria-hidden="true">
          <div className="lp-grid" /><div className="lp-aurora lp-aurora-a" /><div className="lp-aurora lp-aurora-b" /><div className="lp-noise" />
        </div>
        <Logo />
        <div className="auth-side-body">
          <div>
            <h1>{mode === 'sign-up' ? <>Your first two reels<br />are on us.</> : <>Welcome back to<br />your reel studio.</>}</h1>
            <ul>
              <li><Check size={16} /> Story hooks, tech animations, real logos</li>
              <li><Check size={16} /> Natural Hindi & Hinglish voice</li>
              <li><Check size={16} /> Post-ready 1080×1920 MP4</li>
            </ul>
          </div>
          <div style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
            <div className="lp-phone-glow" />
            <PhoneVideo demo={{ id: mode === 'sign-up' ? 'fastag' : 'whatsapp' }} />
          </div>
        </div>
        <p className="auth-quote">Made with SocialStudio — every frame on this page.</p>
      </aside>
      <main className="auth-main">
        <a href="/" className="auth-back"><ArrowLeft size={15} /> Back to home</a>
        <div className="auth-card-wrap">
          <div className="auth-mobile-logo"><Logo /></div>
          {peekPendingPlan() && <p className="auth-plan-note">{mode === 'sign-up' ? 'Create your account' : 'Sign in'} to finish buying your credit pack. Payment comes next.</p>}
          {mode === 'sign-up'
            ? <SignUp routing="hash" signInUrl="/sign-in" forceRedirectUrl="/" signInForceRedirectUrl="/" />
            : <SignIn routing="hash" signUpUrl="/sign-up" forceRedirectUrl="/" signUpForceRedirectUrl="/" />}
        </div>
      </main>
    </div>
  );
}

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
      <button className="btn btn-secondary" onClick={() => void signOut({ redirectUrl: '/' })}>Sign out</button>
    </div>
  </section></AccessScreen>;
  if (!account) return <AccessScreen><p role="status">Opening your workspace…</p></AccessScreen>;
  return <DialogProvider><Studio key={account.id} userId={account.id} account={account} accountControls={<UserButton />} /></DialogProvider>;
}

function StudioAccess({ Studio }) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const path = route();
  const authPath = path === '/sign-in' || path === '/sign-up';
  const publicPath = publicPaths.includes(path);
  // Signed-in users landing on an auth URL go straight to the studio.
  useEffect(() => {
    if (isSignedIn && authPath) window.history.replaceState(null, '', '/');
  }, [isSignedIn, authPath]);
  // Pricing, legal and contact pages: open to everyone, signed in or not.
  if (publicPath) return <PublicPage path={path} signedIn={Boolean(isLoaded && isSignedIn)} />;
  if (!isLoaded) return authPath ? <AuthPage mode={path.slice(1)} /> : <AccessScreen><p role="status">Loading SocialStudio…</p></AccessScreen>;
  if (isSignedIn) return <SignedInStudio key={userId} Studio={Studio} getToken={getToken} />;
  if (authPath) return <AuthPage mode={path.slice(1)} />;
  return <Landing />;
}

/** Site-only build: the public pages, with sign-in and the studio showing "opening soon" (no Clerk, no API). */
export function SiteOnlyShell() {
  const path = route();
  if (publicPaths.includes(path)) return <PublicPage path={path} />;
  if (path !== '/') return <PublicPage path="/opening-soon" />;
  return <Landing />;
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
  return <ClerkProvider publishableKey={key} appearance={appearance} afterSignOutUrl="/">
    <StudioAccess Studio={Studio} />
  </ClerkProvider>;
}
