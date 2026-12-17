// Public landing page shown to signed-out visitors at "/". Sign in → /sign-in, free trial → /sign-up (both Clerk).
// Nav, Footer, Pricing and Faq are shared with the public pages (PublicPages.jsx).
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bookmark, Building2, CalendarClock, Captions, Check, ChevronDown, Clapperboard, Hash, Heart, Image as ImageIcon, Languages, Menu, MessageCircle, MousePointer2, Play, Send, Sparkles, Wand2, X, Zap } from 'lucide-react';
import '../styles/landing.css';
import { PlayMark } from '../components/BrandMark.jsx';
import { IPhone } from '../components/IPhone.jsx';
import { rememberPendingPlan } from '../lib/pending-plan.js';
import { OfferTag } from '../components/OfferTag.jsx';
import { SiteBanner } from '../components/SiteBanner.jsx';

const DEMOS = [
  { id: 'whatsapp', title: 'How WhatsApp delivers 1,000 messages after a week offline', topic: 'System design', tag: 'Tech' },
  { id: 'fastag', title: 'How FASTag deducts toll automatically', topic: 'Payments', tag: 'Auto' },
  { id: 'finance', title: '₹5,000 SIP for 20 years', topic: 'Personal finance', tag: 'Finance' },
];

const TOPICS = ['WhatsApp offline sync', 'UPI payments', 'FASTag tolls', 'SIP compounding', 'Kafka queues', 'Zomato delivery ETA', 'Credit score', 'Uber surge pricing', 'GST invoices', 'Netflix streaming', 'Redis caching', 'Instagram likes'];

const STEPS = [
  { icon: Wand2, title: 'Drop a topic', text: 'Type any topic and an angle. Or paste your own script.' },
  { icon: Sparkles, title: 'AI writes the story', text: 'A hook, a clear explanation and a payoff, in the style that goes viral.' },
  { icon: Languages, title: 'Natural voice', text: 'Hinglish or English, in the voice and speed you pick, timed to every word.' },
  { icon: Clapperboard, title: 'Animated & rendered', text: 'Story scenes, glowing tech flows, real logos — 1080×1920, ready to post.' },
  { icon: Send, title: 'Download and post', text: 'Save the MP4 and the caption written for it, then post. Direct Instagram publishing is coming soon.' },
];

const FEATURES = [
  { icon: ImageIcon, title: 'Cinematic story hooks', text: 'Every reel opens on an illustrated scene with overlays timed to the spoken words.', wide: true },
  { icon: Zap, title: 'Explainers that move', text: 'Packets flow, numbers count, steps light up — viewers get it even on mute.' },
  { icon: Building2, title: 'Real company logos', text: '3,400+ brands found automatically. Upload any missing one once.' },
  { icon: Languages, title: 'Pronunciation control', text: 'Fix how FASTag or NPCI is spoken once; it sticks for every reel.', wide: true },
  { icon: Captions, title: 'Built for mute', text: 'Word-timed captions and on-screen text carry the whole story.', wide: true },
  { icon: Hash, title: 'Ready to post', text: 'Every reel comes with a post caption and hashtags. One-click Instagram publishing is coming soon.' },
];

// The free trial card is fixed; paid credit packs come from the plan master (MongoDB `plans`, GET /api/plans).
const TRIAL_PLAN = { name: 'Free trial', price: '₹0', note: 'to start', reels: '2 free credits', points: ['Full studio access', 'Hinglish or English voice + captions', 'Reels carry a DYC Studio watermark', 'No card needed'] };
const rupees = value => `₹${Number(value).toLocaleString('en-IN')}`;

function usePlans() {
  const [plans, setPlans] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/plans', { signal: controller.signal })
      .then(response => (response.ok ? response.json() : { plans: [] }))
      .then(data => setPlans(data.plans || []))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return plans;
}

const FAQS = [
  ['Do I need editing skills?', 'No. You type a topic (or paste a script), and DYC Studio writes, voices, animates and renders the reel. You can still edit any line before rendering.'],
  ['Can DYC Studio post to Instagram for me?', 'Not yet — direct publishing is coming soon. Today you download the reel, copy the caption the studio wrote for it, and post it from the Instagram app. It takes about a minute. When publishing launches, it will be free.'],
  ['Which languages are supported?', 'Hinglish and English. Pick the language, voice and speed in Preferences, and change them for any single reel. More Indian languages are on the way.'],
  ['Who owns the videos?', 'You do. Download the MP4 and post it anywhere — Instagram, YouTube Shorts, LinkedIn, WhatsApp.'],
  ['Is it only for tech topics?', 'No. The story-explainer format works for tech, fintech, personal finance, business case studies, science and more.'],
  ['Do credits expire?', 'No. Plans are one-time credit packs: buy when you need them, and unused credits stay in your account. One credit makes one finished reel.'],
];

/** Fade/slide sections in as they scroll into view. Also watches for sections added later (the plan cards and
 *  demo reels arrive from separate requests, in any order), so nothing is left invisible. */
function useReveal() {
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-in'); observer.unobserve(entry.target); }
    }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
    const watch = root => {
      if (root.matches?.('[data-reveal]:not(.is-in)')) observer.observe(root);
      root.querySelectorAll?.('[data-reveal]:not(.is-in)').forEach(item => observer.observe(item));
    };
    watch(document.body);
    const added = new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => node.nodeType === 1 && watch(node))));
    added.observe(document.body, { childList: true, subtree: true });
    return () => { observer.disconnect(); added.disconnect(); };
  }, []);
}

const spotlight = event => {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
};

export function Logo() {
  return <a href="/" className="lp-logo" aria-label="DYC Studio home"><span className="lp-logo-mark"><PlayMark size={14} color="#000" /></span><span className="lp-logo-text"><span className="lp-logo-name">DYC <span>Studio</span></span><span className="lp-logo-tag">Design Your Content</span></span></a>;
}

/** home: on the landing page (section links scroll); elsewhere they go back to it. signedIn: show "Open studio". */
export function Nav({ home = true, signedIn = false }) {
  const at = id => (home ? `#${id}` : `/#${id}`);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = event => event.key === 'Escape' && setOpen(false);
    const onResize = () => window.innerWidth > 1024 && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); };
  }, [open]);
  const links = [[at('demos'), 'Demos'], [at('how'), 'How it works'], [at('instagram'), 'Instagram'], ['/pricing', 'Pricing'], [at('faq'), 'FAQ']];
  return (
    <header className={`lp-nav ${scrolled || open ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
      <SiteBanner place="landing" />
      <div className="lp-container lp-nav-inner">
        <Logo />
        <nav className="lp-nav-links">
          {links.map(([href, label]) => <a key={label} href={href}>{label}</a>)}
        </nav>
        <div className="lp-nav-actions">
          {signedIn
            ? <a href="/" className="lp-btn lp-btn-primary">Open studio <ArrowRight size={14} /></a>
            : <><a href="/sign-in" className="lp-btn lp-btn-ghost">Sign in</a><a href="/sign-up" className="lp-btn lp-btn-primary">Start free trial</a></>}
          <button type="button" className="lp-nav-toggle" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="lp-nav-menu" onClick={() => setOpen(value => !value)}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {open && (
        <nav id="lp-nav-menu" className="lp-nav-menu lp-container">
          {links.map(([href, label]) => <a key={label} href={href} onClick={() => setOpen(false)}>{label}</a>)}
          {!signedIn && <a href="/sign-in" className="lp-nav-menu-signin">Sign in</a>}
        </nav>
      )}
    </header>
  );
}

/** Animated "data flow" lines behind the hero — the same glowing-packet language the reels use. */
function FlowLines() {
  const paths = [
    'M-40 120 C 240 60, 420 220, 760 140 S 1180 40, 1500 160',
    'M-40 420 C 300 360, 520 520, 860 430 S 1260 320, 1500 460',
    'M-40 640 C 260 700, 560 560, 900 660 S 1280 760, 1500 620',
  ];
  return (
    <svg className="lp-flow" viewBox="0 0 1440 760" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="lp-line" x1="0" x2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="lp-dot"><stop offset="0" stopColor="#a5f3fc" /><stop offset="1" stopColor="#22d3ee" stopOpacity="0" /></radialGradient>
      </defs>
      {paths.map((d, i) => (
        <g key={d}>
          <path id={`lp-path-${i}`} d={d} fill="none" stroke="url(#lp-line)" strokeWidth="1" />
          {[0, 1].map(k => (
            <circle key={k} r="5" fill="url(#lp-dot)">
              <animateMotion dur={`${9 + i * 2}s`} begin={`${k * (4 + i)}s`} repeatCount="indefinite" rotate="auto">
                <mpath href={`#lp-path-${i}`} />
              </animateMotion>
            </circle>
          ))}
        </g>
      ))}
    </svg>
  );
}

// What each demo shows under the reel, as a reels app would.
const DEMO_POSTS = {
  whatsapp: { caption: 'A week offline, 1,000 messages waiting. Where were they all this time?', likes: '24.1K', comments: '412' },
  fastag: { caption: 'The toll is paid before the barrier lifts. Here is how.', likes: '9,870', comments: '206' },
  finance: { caption: '₹5,000 a month for 20 years. The answer surprises most people.', likes: '15.3K', comments: '389' },
};

/** A demo reel inside the iPhone 15 Pro frame (components/IPhone.jsx). */
export function PhoneVideo({ demo, muted = true, onToggleSound, className = '' }) {
  return <IPhone demo={{ ...DEMO_POSTS[demo.id], ...demo }} muted={muted} onToggleSound={onToggleSound} className={className} />;
}

function IgGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

/** Rendering → Reel ready → Ready to post, on a loop. */
function RenderChip() {
  const [progress, setProgress] = useState(12);
  useEffect(() => {
    const timer = setInterval(() => setProgress(value => (value >= 136 ? 8 : value + 4)), 260);
    return () => clearInterval(timer);
  }, []);
  const posted = progress >= 116;
  return (
    <div className={`lp-chip lp-chip-render ${posted ? 'is-posted' : ''}`}>
      <span className="lp-chip-label">
        {posted ? <><span className="lp-ig-dot"><IgGlyph size={11} /></span>Ready to post</> : progress >= 100 ? 'Reel ready' : 'Rendering 1080×1920'}
      </span>
      <span className="lp-chip-bar"><i style={{ width: `${Math.min(progress, 100)}%` }} /></span>
    </div>
  );
}

/** The hero phone leans gently toward the pointer. */
const tilt = event => {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--ry', `${((event.clientX - rect.left) / rect.width - 0.5) * 10}deg`);
  event.currentTarget.style.setProperty('--rx', `${((event.clientY - rect.top) / rect.height - 0.5) * -8}deg`);
};
const untilt = event => { event.currentTarget.style.setProperty('--ry', '0deg'); event.currentTarget.style.setProperty('--rx', '0deg'); };

function Hero({ demos }) {
  const [muted, setMuted] = useState(true);
  const demo = demos[0];
  const words = ['Turn', 'any', 'topic', 'into a'];
  return (
    <section className="lp-hero">
      <div className="lp-hero-bg" aria-hidden="true">
        <div className="lp-grid" />
        <div className="lp-aurora lp-aurora-a" /><div className="lp-aurora lp-aurora-b" /><div className="lp-aurora lp-aurora-c" />
        <FlowLines />
        <div className="lp-noise" />
      </div>
      <div className="lp-container lp-hero-inner">
        <div className="lp-hero-copy">
          <a href="#demos" className="lp-pill"><span className="lp-pill-dot" />AI reel studio for Indian creators<ArrowRight size={13} /></a>
          <h1 className="lp-title">
            {words.map((word, i) => <span key={word} className="lp-word" style={{ animationDelay: `${0.08 * i}s` }}>{word}&nbsp;</span>)}
            <span className="lp-word lp-gradient-text" style={{ animationDelay: '0.45s' }}>viral explainer reel.</span>
          </h1>
          <p className="lp-sub">
            DYC Studio writes the story, speaks it in natural Hinglish or English, animates every concept and renders a 9:16 reel with its post caption, ready to post. In minutes, not days.
          </p>
          <div className="lp-cta-row">
            <a href="/sign-up" className="lp-btn lp-btn-primary lp-btn-lg">Start free trial <ArrowRight size={16} /></a>
            <a href="#demos" className="lp-btn lp-btn-outline lp-btn-lg"><Play size={15} fill="currentColor" /> Watch demos</a>
          </div>
          <div className="lp-trust">
            <span><Check size={14} /> 2 free reels</span><span><Check size={14} /> No card required</span><span><Check size={14} /> Hinglish or English voice</span>
          </div>
        </div>
        <div className="lp-hero-visual" onMouseMove={tilt} onMouseLeave={untilt}>
          <div className="lp-phone-glow" />
          <div className="lp-tilt"><PhoneVideo demo={demo} muted={muted} onToggleSound={() => setMuted(value => !value)} className="lp-phone-hero" /></div>
          <div className="lp-chip lp-chip-a"><span className="lp-tick"><Check size={11} strokeWidth={3} /></span>Script written · 7 scenes</div>
          <div className="lp-chip lp-chip-b"><span className="lp-tick"><Check size={11} strokeWidth={3} /></span>Voice · word-timed</div>
          <div className="lp-chip lp-chip-c"><span className="lp-tick"><Check size={11} strokeWidth={3} /></span>Real logos added</div>
          <RenderChip />
        </div>
      </div>
    </section>
  );
}

function Marquee() {
  const row = [...TOPICS, ...TOPICS];
  return (
    <section className="lp-marquee" aria-label="Example topics">
      <p className="lp-marquee-label">Made for every “how does it work?” topic</p>
      <div className="lp-marquee-track">{row.map((topic, i) => <span key={i} className="lp-marquee-item">{topic}</span>)}</div>
    </section>
  );
}

function Demos({ demos }) {
  const [open, setOpen] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = event => { if (event.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <section id="demos" className="lp-section">
      <div className="lp-container">
        <div className="lp-head" data-reveal>
          <span className="lp-eyebrow">Demos</span>
          <h2>Real reels. Made by DYC Studio.</h2>
          <p>Every frame below was written, voiced, animated and rendered by the studio. Tap one to watch with sound.</p>
        </div>
        <div className="lp-demo-grid">
          {demos.map((demo, i) => (
            <button type="button" key={demo.id} className="lp-demo" data-reveal style={{ transitionDelay: `${i * 0.08}s` }} onMouseMove={spotlight} onClick={() => setOpen(demo)}>
              <PhoneVideo demo={demo} className="lp-phone-demo" />
              <div className="lp-demo-meta">
                <span className="lp-tag">{demo.tag}</span>
                <h3>{demo.title}</h3>
                <span className="lp-demo-play"><Play size={13} fill="currentColor" /> Watch with sound</span>
              </div>
            </button>
          ))}
        </div>
      </div>
      {open && (
        <div className="lp-modal" role="dialog" aria-modal="true" aria-label={open.title} onClick={() => setOpen(null)}>
          <div className="lp-modal-body" onClick={event => event.stopPropagation()}>
            <button type="button" className="lp-modal-close" onClick={() => setOpen(null)} aria-label="Close"><X size={18} /></button>
            <video src={`/demos/${open.id}.mp4`} poster={`/demos/${open.id}.jpg`} autoPlay controls playsInline />
          </div>
        </div>
      )}
    </section>
  );
}

const IG_STAGES = ['preview', 'click', 'posting', 'posted'];
const IG_CAPTION = 'How does WhatsApp deliver 1,000 messages after a week offline? 📱 The server keeps them safe until your phone wakes up.';

/** A looping, animated mock of the studio: preview → Approve → Posting… → live on Instagram. Runs only on screen. */
function IgShowcase({ poster }) {
  const ref = useRef(null);
  const [stage, setStage] = useState(0);
  const [typed, setTyped] = useState(0);
  const [likes, setLikes] = useState(0);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return undefined;
    const lengths = [3400, 900, 1900, 3600];
    const timer = setTimeout(() => setStage(value => (value + 1) % IG_STAGES.length), lengths[stage]);
    return () => clearTimeout(timer);
  }, [stage, visible]);
  useEffect(() => {
    if (!visible || IG_STAGES[stage] !== 'preview') return undefined;
    setTyped(0);
    const timer = setInterval(() => setTyped(value => (value >= IG_CAPTION.length ? value : value + 3)), 40);
    return () => clearInterval(timer);
  }, [stage, visible]);
  useEffect(() => {
    if (IG_STAGES[stage] !== 'posted') { setLikes(0); return undefined; }
    const timer = setInterval(() => setLikes(value => Math.min(value + Math.ceil(Math.random() * 37), 1284)), 70);
    return () => clearInterval(timer);
  }, [stage]);
  const name = IG_STAGES[stage];
  return (
    <div ref={ref} className={`lp-ig-stage is-${name}`} aria-hidden="true">
      <div className="lp-ig-glow" />
      <div className="lp-ig-card">
        {name !== 'posted' ? (
          <div className="lp-ig-studio">
            <div className="lp-ig-bar"><IgGlyph size={13} /> Preview your post</div>
            <div className="lp-ig-row">
              <div className="lp-ig-thumb" style={{ backgroundImage: `url(${poster})` }}><Play size={14} fill="currentColor" /></div>
              <div className="lp-ig-caption">
                <span className="lp-ig-label">Caption · written for you</span>
                <p>{IG_CAPTION.slice(0, name === 'preview' ? typed : IG_CAPTION.length)}<i className="lp-ig-caret" /></p>
                <span className="lp-ig-tags"><Hash size={11} />tech #systemdesign #whatsapp</span>
              </div>
            </div>
            <div className="lp-ig-switch"><span>Also show in profile grid</span><i /></div>
            {name === 'posting'
              ? <div className="lp-ig-posting"><span className="lp-ig-spin" />Posting to @yourbrand…</div>
              : <div className="lp-ig-approve">Approve and publish<MousePointer2 className="lp-ig-cursor" size={18} fill="#fff" /></div>}
          </div>
        ) : (
          <div className="lp-ig-post">
            <div className="lp-ig-head"><span className="lp-ig-avatar" /><b>yourbrand</b><span className="lp-ig-badge"><Check size={10} strokeWidth={3} /> Posted</span></div>
            <div className="lp-ig-media" style={{ backgroundImage: `url(${poster})` }}><Heart className="lp-ig-pop" size={64} fill="#fff" strokeWidth={0} /></div>
            <div className="lp-ig-actions"><Heart size={18} fill="#ef4444" stroke="#ef4444" /><MessageCircle size={18} /><Send size={18} /><Bookmark size={18} className="lp-ig-save" /></div>
            <p className="lp-ig-likes">{likes.toLocaleString('en-IN')} likes</p>
            <p className="lp-ig-text"><b>yourbrand</b> {IG_CAPTION.slice(0, 64)}…</p>
          </div>
        )}
      </div>
      <div className="lp-ig-cal">
        <div className="lp-ig-cal-head"><CalendarClock size={13} /> Scheduled</div>
        <div className="lp-ig-week">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, i) => <span key={i} className={i === 4 ? 'is-pick' : i === 1 || i === 6 ? 'is-busy' : ''}>{day}</span>)}
        </div>
        <div className="lp-ig-slot"><span className="lp-ig-slot-dot" />Fri · 7:00 pm<small>UPI explained</small></div>
      </div>
    </div>
  );
}

function InstagramSection({ demos }) {
  const poster = `/demos/${demos[0].id}.jpg`;
  const points = [
    { icon: Send, title: 'One click to publish', text: 'Approve the preview and your reel goes live on Instagram — no downloading, no phone transfers.' },
    { icon: CalendarClock, title: 'Schedule up to 10 days ahead', text: 'Pick the hour your audience is online. Change the time or cancel any post before it goes out.' },
    { icon: Hash, title: 'Caption and hashtags included', text: 'A ready-to-post caption is written with every script. Edit it in the preview if you like.' },
    { icon: Check, title: 'No Facebook page needed', text: 'Connect a Business or Creator account once with “Continue with Instagram”.' },
  ];
  return (
    <section id="instagram" className="lp-section">
      <div className="lp-container lp-ig">
        <div className="lp-ig-copy" data-reveal>
          <div className="lp-ig-eyebrow-row">
            <span className="lp-eyebrow">New · Instagram publishing</span>
            <span className="lp-ig-soon-pill"><i aria-hidden="true" />Launching Soon</span>
          </div>
          <h2>Made in minutes.<br /><span className="lp-gradient-text">Soon: one-click posting.</span></h2>
          <p>Coming soon: your reel won’t stop at a download. Send it straight to Instagram, or line up a week of posts and let DYC Studio publish them on time. Until then, download the reel and post it with the caption written for it.</p>
          <ul className="lp-ig-points">
            {points.map(({ icon: Icon, title, text }) => (
              <li key={title}><span className="lp-ig-icon"><Icon size={16} /></span><div><b>{title}</b><span>{text}</span></div></li>
            ))}
          </ul>
          <a href="/sign-up" className="lp-btn lp-btn-primary lp-btn-lg">Try it free <ArrowRight size={16} /></a>
        </div>
        <div data-reveal><IgShowcase poster={poster} /></div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how" className="lp-section">
      <div className="lp-container">
        <div className="lp-head" data-reveal>
          <span className="lp-eyebrow">How it works</span>
          <h2>From idea to posted reel in five steps.</h2>
          <p>No timeline, no keyframes, no stock-footage hunting.</p>
        </div>
        <div className="lp-steps" data-reveal>
          <div className="lp-steps-line"><i /></div>
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="lp-step" style={{ transitionDelay: `${i * 0.1}s` }}>
              <div className="lp-step-icon"><Icon size={20} /><span className="lp-step-num">{i + 1}</span></div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="lp-section">
      <div className="lp-container">
        <div className="lp-head" data-reveal>
          <span className="lp-eyebrow">Features</span>
          <h2>Everything a viral explainer needs.</h2>
          <p>The format top tech and finance creators use — automated.</p>
        </div>
        <div className="lp-bento">
          {FEATURES.map(({ icon: Icon, title, text, wide }, i) => (
            <article key={title} className={`lp-card ${wide ? 'lp-card-wide' : ''}`} data-reveal style={{ transitionDelay: `${(i % 3) * 0.08}s` }} onMouseMove={spotlight}>
              <div className="lp-card-icon"><Icon size={18} /></div>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <div className="lp-stats" data-reveal>
          <div><strong>~5 min</strong><span>topic to finished reel</span></div>
          <div><strong>3,400+</strong><span>brand logos built in</span></div>
          <div><strong>1080×1920</strong><span>post-ready 9:16 MP4</span></div>
          <div><strong>Hinglish</strong><span>& English narration</span></div>
        </div>
      </div>
    </section>
  );
}

export function Pricing() {
  const packs = usePlans();
  const cards = [
    { ...TRIAL_PLAN, id: 'trial' },
    ...packs.map(plan => ({
      id: plan.id, name: plan.name, price: rupees(plan.price), mrp: plan.mrp ? rupees(plan.mrp) : null, note: 'one-time', offer: plan.offer,
      reels: `${plan.credits} credits`, points: plan.features, popular: plan.popular,
    })),
  ];
  return (
    <section id="pricing" className="lp-section">
      <div className="lp-container">
        <div className="lp-head" data-reveal>
          <span className="lp-eyebrow">Pricing</span>
          <h2>Start free. Upgrade when you grow.</h2>
          <p>One-time credit packs that never expire. One credit = one finished reel.</p>
        </div>
        <div className="lp-plans">
          {cards.map((plan, i) => (
            <article key={plan.id} className={`lp-plan ${plan.popular ? 'is-popular' : ''}`} data-reveal style={{ transitionDelay: `${i * 0.07}s` }} onMouseMove={spotlight}>
              {plan.popular && <span className="lp-plan-badge">Most popular</span>}
              <h3>{plan.name}</h3>
              {plan.offer && <OfferTag offer={plan.offer} className="lp-plan-offer" />}
              <div className="lp-plan-price">{plan.mrp && <s>{plan.mrp}</s>}<strong>{plan.price}</strong><span>{plan.note}</span></div>
              <p className="lp-plan-reels">{plan.reels}</p>
              <ul>{plan.points.map(point => <li key={point}><Check size={14} />{point}</li>)}</ul>
              {plan.id === 'trial'
                ? <a href="/sign-up" className="lp-btn lp-btn-outline lp-btn-block">Start free trial</a>
                // Paid pack: sign up (or in) first; the studio then opens Buy credits with this pack selected.
                : <a href="/sign-up" onClick={() => rememberPendingPlan(plan.id)} className={`lp-btn ${plan.popular ? 'lp-btn-primary' : 'lp-btn-outline'} lp-btn-block`}>Buy {plan.name}</a>}
            </article>
          ))}
        </div>
        <p className="lp-fine">Prices include GST. Every account starts with 2 free credits. Free reels carry a DYC Studio watermark; any credit pack removes it from all your reels. Credit packs are not refundable — see the <a href="/refund-policy">refund policy</a>.</p>
      </div>
    </section>
  );
}

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" className="lp-section">
      <div className="lp-container lp-faq-wrap">
        <div className="lp-head" data-reveal>
          <span className="lp-eyebrow">FAQ</span>
          <h2>Questions, answered.</h2>
        </div>
        <div className="lp-faq" data-reveal>
          {FAQS.map(([q, a], i) => (
            <div key={q} className={`lp-faq-item ${open === i ? 'is-open' : ''}`}>
              <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>{q}<ChevronDown size={18} /></button>
              <div className="lp-faq-answer"><p>{a}</p></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="lp-section">
      <div className="lp-container">
        <div className="lp-final" data-reveal>
          <div className="lp-final-glow" aria-hidden="true" />
          <h2>Your next viral reel is five minutes away.</h2>
          <p>Try DYC Studio free — two complete reels, no card needed.</p>
          <a href="/sign-up" className="lp-btn lp-btn-primary lp-btn-lg">Start free trial <ArrowRight size={16} /></a>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  const columns = [
    ['Product', [['Demos', '/#demos'], ['Instagram publishing', '/#instagram'], ['Pricing', '/pricing'], ['FAQ', '/#faq']]],
    ['Company', [['Contact us', '/contact'], ['Sign in', '/sign-in'], ['Start free trial', '/sign-up']]],
    ['Legal', [['Terms of service', '/terms'], ['Privacy policy', '/privacy'], ['Refund policy', '/refund-policy'], ['Data deletion', '/data-deletion']]],
  ];
  return (
    <footer className="lp-footer">
      <div className="lp-container lp-footer-inner">
        <div><Logo /><p>AI explainer reels for Indian creators — written, voiced and made for you.</p></div>
        <div className="lp-footer-cols">
          {columns.map(([title, links]) => (
            <nav key={title} aria-label={title}><h4>{title}</h4>{links.map(([label, href]) => <a key={href} href={href}>{label}</a>)}</nav>
          ))}
        </div>
        <p className="lp-copy">© {new Date().getFullYear()} DYC Studio. All rights reserved.</p>
      </div>
    </footer>
  );
}

export function Landing() {
  const demos = DEMOS;
  useReveal();
  useEffect(() => { document.title = 'DYC Studio — Turn any topic into a viral explainer reel'; }, []);
  return (
    <div className="lp">
      <Nav />
      <main>
        <Hero demos={demos} />
        <Marquee />
        <Demos demos={demos} />
        <InstagramSection demos={demos} />
        <HowItWorks />
        <Features />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
