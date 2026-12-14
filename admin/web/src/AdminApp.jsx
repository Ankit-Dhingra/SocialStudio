// Admin layout: side menu + the open section. Sections live at /admin/<section>.
import React, { useEffect, useState } from 'react';
import { UserButton } from '@clerk/react';
import { Cloud, CreditCard, Gauge, Inbox, Megaphone, Package, ShieldCheck, Users as UsersIcon, Zap } from 'lucide-react';
import { Overview } from './pages/Overview.jsx';
import { Users } from './pages/Users.jsx';
import { Plans } from './pages/Plans.jsx';
import { Payments } from './pages/Payments.jsx';
import { Contact } from './pages/Contact.jsx';
import { Banner } from './pages/Banner.jsx';
import { Usage } from './pages/Usage.jsx';
import { Cloudflare } from './pages/Cloudflare.jsx';

const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: Gauge, page: Overview },
  { id: 'users', label: 'Users', icon: UsersIcon, page: Users },
  { id: 'plans', label: 'Plans', icon: Package, page: Plans },
  { id: 'payments', label: 'Payments', icon: CreditCard, page: Payments },
  { id: 'contact', label: 'Contact us', icon: Inbox, page: Contact },
  { id: 'banner', label: 'Banner', icon: Megaphone, page: Banner },
  { id: 'usage', label: 'API usage', icon: Zap, page: Usage },
  { id: 'cloudflare', label: 'Cloudflare', icon: Cloud, page: Cloudflare },
];

/** /admin/<section>/<rest>: the open section and the rest of the path (e.g. a user id). */
const locationFromPath = () => {
  const [id = '', ...rest] = window.location.pathname.replace(/^\/admin\/?/, '').split('/').filter(Boolean);
  return SECTIONS.some(section => section.id === id) ? { section: id, rest: rest.join('/') } : { section: 'overview', rest: '' };
};
const pathOf = (section, rest = '') => section === 'overview' && !rest ? '/admin' : `/admin/${section}${rest ? `/${rest}` : ''}`;

export function AdminApp({ me }) {
  const [location, setLocation] = useState(locationFromPath);
  const current = location.section;
  useEffect(() => {
    const onPop = () => setLocation(locationFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const section = SECTIONS.find(item => item.id === current);
  useEffect(() => { document.title = `${section.label} — DYC Studio Admin`; }, [section]);
  /** Opens a section (and optionally a page inside it, e.g. go('users', event, userId)). */
  const go = (id, event, rest = '') => {
    if (event?.metaKey || event?.ctrlKey) return;
    event?.preventDefault();
    if (id === current && rest === location.rest) return;
    window.history.pushState(null, '', pathOf(id, rest));
    setLocation({ section: id, rest });
    window.scrollTo(0, 0);
  };
  const Page = section.page;
  return (
    <div className="ad-layout">
      <aside className="ad-side">
        <div className="ad-brand"><span className="ad-logo"><svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2.6 L13.4 8 L5 13.4 Z" fill="#09090b" stroke="#09090b" strokeWidth="1.2" strokeLinejoin="round" /></svg></span>DYC Studio <b>Admin</b></div>
        <nav className="ad-nav">
          {SECTIONS.map(({ id, label, icon: Icon, page }) => (
            <a key={id} href={pathOf(id)} onClick={event => go(id, event)}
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
        {Page ? <Page go={go} rest={location.rest} /> : (
          <>
            <header className="ad-head"><h1>{section.label}</h1></header>
            <div className="ad-empty">This section is coming next.</div>
          </>
        )}
      </main>
    </div>
  );
}
