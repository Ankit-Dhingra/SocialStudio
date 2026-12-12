// The announcement banner set in admin: an offer or a notice on the landing pages and/or in the studio.
// Closing it hides it for the hours admin chose (or it can't be closed); any edit in admin shows it again.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Megaphone, Sparkles, X } from 'lucide-react';
import '../styles/site-banner.css';
import { bannerVisible } from './banner-rule.js';
import { siteOnly } from '../lib/site-mode.js';

const CLOSED_KEY = 'ss-banner-closed';
let request = null;
/** One request per page load, shared by every place that shows the banner. */
const loadBanner = () => request ??= siteOnly ? Promise.resolve(null) : fetch('/api/banner')
  .then(response => (response.ok ? response.json() : { banner: null }))
  .then(body => body.banner ?? null)
  .catch(() => null);

const readClosed = () => { try { return JSON.parse(localStorage.getItem(CLOSED_KEY)) || null; } catch { return null; } };

export function SiteBanner({ place }) {
  const [banner, setBanner] = useState(null);
  const [closed, setClosed] = useState(readClosed);
  const ref = useRef(null);
  useEffect(() => { let live = true; loadBanner().then(found => live && setBanner(found)); return () => { live = false; }; }, []);
  const visible = bannerVisible(banner, place, closed);

  // Lets fixed headers and page tops make room for the banner (--site-banner-h).
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!visible || !ref.current) { root.style.setProperty('--site-banner-h', '0px'); return undefined; }
    const observer = new ResizeObserver(([entry]) => root.style.setProperty('--site-banner-h', `${Math.ceil(entry.borderBoxSize?.[0]?.blockSize ?? entry.target.offsetHeight)}px`));
    observer.observe(ref.current);
    return () => { observer.disconnect(); root.style.setProperty('--site-banner-h', '0px'); };
  }, [visible]);

  if (!visible) return null;
  const close = () => {
    const record = { version: banner.version, at: Date.now() };
    try { localStorage.setItem(CLOSED_KEY, JSON.stringify(record)); } catch { /* private mode: closes for this page only */ }
    setClosed(record);
  };
  const external = /^https:/i.test(banner.buttonLink || '');
  const Icon = banner.style === 'offer' ? Sparkles : Megaphone;
  return (
    <div ref={ref} className={`site-banner is-${banner.style}`} role="region" aria-label="Announcement">
      <div className="site-banner-inner">
        <Icon size={15} className="site-banner-icon" aria-hidden="true" />
        <p className="site-banner-text">{banner.message}</p>
        {banner.buttonText && banner.buttonLink && (
          <a className="site-banner-btn" href={banner.buttonLink} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            {banner.buttonText} <ArrowRight size={13} aria-hidden="true" />
          </a>
        )}
      </div>
      {banner.reshowHours > 0 && <button type="button" className="site-banner-close" onClick={close} aria-label="Close announcement"><X size={15} /></button>}
    </div>
  );
}
