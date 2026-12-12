// Admin layout: side menu + the open section. Sections live at /admin/<section>.
import React, { useEffect, useState } from 'react';
import { UserButton } from '@clerk/react';
import { CreditCard, Gauge, Inbox, Megaphone, Package, ShieldCheck, Users, Zap } from 'lucide-react';
import { Overview } from './pages/Overview.jsx';

const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: Gauge, page: Overview },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'plans', label: 'Plans', icon: Package },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'contact', label: 'Contact us', icon: Inbox },
  { id: 'banner', label: 'Banner', icon: Megaphone },
  { id: 'usage', label: 'API usage', icon: Zap },
];

const sectionFromPath = () => {
  const id = window.location.pathname.replace(/^\/admin\/?/, '').split('/')[0] || 'overview';
  return SECTIONS.some(section => section.id === id) ? id : 'overview';
};

export function AdminApp({ me }) {
  const [current, setCurrent] = useState(sectionFromPath);
  useEffect(() => {
    const onPop = () => setCurrent(sectionFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const section = SECTIONS.find(item => item.id === current);
  useEffect(() => { document.title = `${section.label} — SocialStudio Admin`; }, [section]);
  const go = (id, event) => {
    event?.preventDefault();
    if (id === current) return;
    window.history.pushState(null, '', id === 'overview' ? '/admin' : `/admin/${id}`);
    setCurrent(id);
    window.scrollTo(0, 0);
  };
  const Page = section.page;
  return (
    <div className="ad-layout">
      <aside className="ad-side">
        <div className="ad-brand"><span className="ad-logo">S</span>SocialStudio <b>Admin</b></div>
        <nav className="ad-nav">
          {SECTIONS.map(({ id, label, icon: Icon, page }) => (
            <a key={id} href={id === 'overview' ? '/admin' : `/admin/${id}`} onClick={event => go(id, event)}
              className={`${id === current ? 'is-active' : ''} ${page ? '' : 'is-soon'}`}>
              <Icon size={16} /><span>{label}</span>{!page && <em>Soon</em>}
            </a>
          ))}
        </nav>
        <div className="ad-side-foot">
          <div className="ad-secure"><ShieldCheck size={14} /> Two-factor sign-in</div>
          <div className="ad-me"><UserButton /><span>{me.email}</span></div>
          <a className="ad-back" href="/">Open the studio →</a>
        </div>
      </aside>
      <main className="ad-main">
        {Page ? <Page go={go} /> : (
          <>
            <header className="ad-head"><h1>{section.label}</h1></header>
            <div className="ad-empty">This section is coming next.</div>
          </>
        )}
      </main>
    </div>
  );
}
