// Banner: the one site-wide announcement (offer or notice) on the landing pages, the studio, or both. A live preview shows
// exactly what visitors will see; every save shows it again to people who closed it.
import React, { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { adminFetch, shortDate } from '../admin-api.js';
import { Field } from '../components/Modal.jsx';
import { BANNER_ICONS, bannerIcon } from '../components/banner-icons.jsx';
import { Switch, toLocalInput } from './Plans.jsx';

const STYLES = [
  ['offer', 'Offer', 'Purple-to-pink gradient, for offers'],
  ['sale', 'Sale', 'Red-to-pink gradient, for urgent sales'],
  ['info', 'Notice', 'Calm dark bar, for news'],
];
const PLACES = [['both', 'Landing + studio'], ['landing', 'Landing pages only'], ['studio', 'Studio only']];
const RESHOW = [[1, 'After 1 hour'], [4, 'After 4 hours'], [12, 'After 12 hours'], [24, 'After 24 hours'], [0, 'Can’t be closed']];
const STATE = { live: ['Live', 'is-good'], ended: ['Ended', 'is-bad'], off: ['Off', ''] };

function Choice({ options, value, onChange }) {
  return <div className="ad-tabs">{options.map(([id, label]) => (
    <button type="button" key={id} className={value === id ? 'is-active' : ''} onClick={() => onChange(id)}>{label}</button>
  ))}</div>;
}

/** Same look as the banner on the site (dashboard/src/components/SiteBanner.jsx). */
function Preview({ form }) {
  const Icon = bannerIcon(form.style, form.icon);
  return (
    <div className={`ad-banner-preview is-${form.style}`}>
      <div className="ad-banner-inner">
        {Icon && <Icon size={15} aria-hidden="true" />}
        <p>{form.message.trim() || 'Your message shows here'}</p>
        {form.buttonText.trim() && <span className="ad-banner-btn"><span className="ad-banner-btn-label">{form.buttonText.trim()}</span><ArrowRight size={13} /></span>}
      </div>
      {Number(form.reshowHours) > 0 && <span className="ad-banner-x"><X size={15} /></span>}
    </div>
  );
}

export function Banner() {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [busy, setBusy] = useState(false);
  const fill = banner => {
    setSaved(banner);
    setForm({
      active: banner.active, message: banner.message, buttonText: banner.buttonText ?? '', buttonLink: banner.buttonLink ?? '',
      style: banner.style, icon: banner.icon ?? 'auto', where: banner.where, reshowHours: banner.reshowHours, endsAt: toLocalInput(banner.endsAt),
    });
  };
  useEffect(() => { adminFetch('/banner').then(fill).catch(err => setError(err.message)); }, []);
  if (!form) return <><header className="ad-head"><h1>Banner</h1></header>{error ? <div className="ad-alert">{error}</div> : <p className="ad-muted">Loading…</p>}</>;

  const set = key => value => setForm(current => ({ ...current, [key]: value }));
  const input = key => ({ value: form[key], onChange: event => set(key)(event.target.value) });
  const save = async () => {
    setBusy(true); setError('');
    try {
      const banner = await adminFetch('/banner', { method: 'PUT', body: JSON.stringify({
        ...form, buttonText: form.buttonText.trim() || null, buttonLink: form.buttonLink.trim() || null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null, reshowHours: Number(form.reshowHours),
      }) });
      fill(banner);
      setFlash(banner.state === 'live' ? 'Saved. The banner is live, and shows again to anyone who had closed it.' : 'Saved. The banner is off.');
      setTimeout(() => setFlash(''), 5000);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const [stateText, stateTone] = STATE[saved.state] ?? STATE.off;

  return (
    <>
      <header className="ad-head">
        <div><h1>Banner</h1><p className="ad-muted">One announcement at a time, on the landing pages, in the studio, or both.</p></div>
        <span className={`ad-badge ${stateTone}`}>{stateText}{saved.updatedAt ? ` · saved ${shortDate(saved.updatedAt)}` : ''}</span>
      </header>
      {flash && <div className="ad-success">{flash}</div>}

      <section className="ad-panel ad-banner-stage">
        <span className="ad-muted ad-banner-label">Preview</span>
        <Preview form={form} />
      </section>

      <section className="ad-panel ad-banner-form">
        <Switch checked={form.active} onChange={set('active')} label="Show the banner" hint="Off hides it everywhere; your text stays saved." />
        <Field label="Message" hint={`${form.message.length}/160`}>
          <textarea rows={2} maxLength={160} {...input('message')} placeholder="e.g. New Year offer: Creator pack at ₹899 till 31 Dec" />
        </Field>
        <div className="ad-field-row">
          <Field label="Button text (optional)"><input maxLength={24} {...input('buttonText')} placeholder="See packs" /></Field>
          <Field label="Button link" hint="A page like /pricing, or a full https:// link"><input {...input('buttonLink')} placeholder="/pricing" /></Field>
        </div>
        <div className="ad-field"><span>Style</span>
          <div className="ad-style-pick">{STYLES.map(([id, label, hint]) => (
            <button type="button" key={id} className={`ad-style-card ${form.style === id ? 'is-active' : ''}`} onClick={() => set('style')(id)}>
              <span className={`ad-style-swatch is-${id}`} /><b>{label}</b><small>{hint}</small>
            </button>
          ))}</div>
        </div>
        <div className="ad-field"><span>Icon</span>
          <div className="ad-icon-pick" role="radiogroup" aria-label="Banner icon">{BANNER_ICONS.map(([id, label]) => {
            const Shown = id === 'auto' ? bannerIcon(form.style, 'auto') : bannerIcon(form.style, id);
            return (
              <button type="button" key={id} role="radio" aria-checked={form.icon === id} title={id === 'auto' ? 'Follows the style' : label}
                className={`ad-icon-card ${form.icon === id ? 'is-active' : ''} ${id === 'auto' ? 'is-auto' : ''}`} onClick={() => set('icon')(id)}>
                {Shown ? <Shown size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" className="ad-icon-none" />}
                <small>{label}</small>
              </button>
            );
          })}</div>
        </div>
        <div className="ad-field"><span>Where</span><Choice options={PLACES} value={form.where} onChange={set('where')} /></div>
        <div className="ad-field-row">
          <Field label="If someone closes it, show again" hint={Number(form.reshowHours) === 0 ? 'No close button.' : 'Saving any change shows it again to everyone.'}>
            <select value={form.reshowHours} onChange={event => set('reshowHours')(Number(event.target.value))}>
              {RESHOW.map(([hours, label]) => <option key={hours} value={hours}>{label}</option>)}
            </select>
          </Field>
          <Field label="Ends (optional)" hint="India time. After this it hides by itself.">
            <input type="datetime-local" {...input('endsAt')} />
          </Field>
        </div>
        {error && <div className="ad-alert">{error}</div>}
        <div className="ad-actions">
          <button className="ad-btn" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save banner'}</button>
          <button className="ad-btn ad-btn-ghost" onClick={() => fill(saved)} disabled={busy}>Undo changes</button>
        </div>
      </section>
    </>
  );
}
