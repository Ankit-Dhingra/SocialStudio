// Public landing page shown to signed-out visitors at "/". Sign in → /sign-in, free trial → /sign-up (both Clerk).
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Captions, Clapperboard, Languages, Play, Sparkles, Volume2, VolumeX, Wand2, X, Zap, Building2, Image as ImageIcon, Download } from 'lucide-react';
import '../styles/landing.css';
import { rememberPendingPlan } from '../lib/pending-plan.js';

const DEMOS = [
  { id: 'whatsapp', title: 'How WhatsApp delivers 1,000 messages after a week offline', topic: 'System design', tag: 'Tech' },
  { id: 'fastag', title: 'How FASTag deducts toll automatically', topic: 'Payments', tag: 'Fintech' },
  { id: 'finance', title: 'SIP: ₹5,000 a month for 20 years', topic: 'Personal finance', tag: 'Finance' },
];

const TOPICS = ['WhatsApp offline sync', 'UPI payments', 'FASTag tolls', 'SIP compounding', 'Kafka queues', 'Zomato delivery ETA', 'Credit score', 'Uber surge pricing', 'GST invoices', 'Netflix streaming', 'Redis caching', 'Instagram likes'];

const STEPS = [
  { icon: Wand2, title: 'Drop a topic', text: 'Type any topic and an angle. Or paste your own script.' },
  { icon: Sparkles, title: 'AI writes the story', text: 'A hook, a clear explanation and a payoff, in the style that goes viral.' },
  { icon: Languages, title: 'Natural Hindi voice', text: 'Studio-grade Hindi & Hinglish voice, timed to every word.' },
  { icon: Clapperboard, title: 'Animated & rendered', text: 'Story scenes, glowing tech flows, real logos — 1080×1920, ready to post.' },
];

const FEATURES = [
  { icon: ImageIcon, title: 'Cinematic story hooks', text: 'Every reel opens on an illustrated scene with overlays timed to the spoken words.', wide: true },
  { icon: Zap, title: 'Explainers that move', text: 'Packets flow, numbers count, steps light up — viewers get it even on mute.' },
  { icon: Building2, title: 'Real company logos', text: '3,400+ brands found automatically. Upload any missing one once.' },
  { icon: Languages, title: 'Pronunciation control', text: 'Fix how FASTag or NPCI is spoken once; it sticks for every reel.', wide: true },
  { icon: Captions, title: 'Built for mute', text: 'Word-timed captions and on-screen text carry the whole story.', wide: true },
  { icon: Download, title: 'Post-ready MP4', text: '9:16, 1080×1920, music and sound effects mixed in.' },
];

// The free trial card is fixed; paid credit packs come from the plan master (MongoDB `plans`, GET /api/plans).
const TRIAL_PLAN = { name: 'Free trial', price: '₹0', note: 'to start', reels: '2 free credits', points: ['Full studio access', 'Hindi voice + captions', 'No card needed'] };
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
  ['Do I need editing skills?', 'No. You type a topic (or paste a script), and SocialStudio writes, voices, animates and renders the reel. You can still edit any line before rendering.'],
  ['Which languages are supported?', 'Hindi and Hinglish narration today, with captions that keep your original words. More Indian languages are on the way.'],
  ['Who owns the videos?', 'You do. Download the MP4 and post it anywhere — Instagram, YouTube Shorts, LinkedIn.'],
  ['Is it only for tech topics?', 'No. The story-explainer format works for tech, fintech, personal finance, business case studies, science and more.'],
  ['Do credits expire?', 'No. Plans are one-time credit packs: buy when you need them, and unused credits stay in your account. One credit makes one finished reel.'],
];

/** Fade/slide sections in as they scroll into view. */
function useReveal(dependency) {
  useEffect(() => {
    const items = document.querySelectorAll('[data-reveal]:not(.is-in)');
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-in'); observer.unobserve(entry.target); }
    }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
    items.forEach(item => observer.observe(item));
    return () => observer.disconnect();
  }, [dependency]);
}

/** Keep only demos whose video file exists (the finance demo may not be rendered yet). */
function useAvailableDemos() {
  const [demos, setDemos] = useState(DEMOS.slice(0, 2));
  useEffect(() => {
    let alive = true;
    Promise.all(DEMOS.map(demo => fetch(`/demos/${demo.id}.mp4`, { method: 'HEAD' })
      .then(response => (response.ok && (response.headers.get('content-type') || '').includes('video') ? demo : null))
      .catch(() => null)))
      .then(list => { if (alive) setDemos(list.filter(Boolean)); });
    return () => { alive = false; };
  }, []);
  return demos;
}

const spotlight = event => {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
};

export function Logo() {
  return <a href="/" className="lp-logo"><span className="lp-logo-mark"><Zap size={15} fill="#000" strokeWidth={0} /></span>SocialStudio</a>;
}

function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <header className={`lp-nav ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="lp-container lp-nav-inner">
        <Logo />
        <nav className="lp-nav-links">
          <a href="#demos">Demos</a><a href="#how">How it works</a><a href="#features">Features</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a>
        </nav>
        <div className="lp-nav-actions">
          <a href="/sign-in" className="lp-btn lp-btn-ghost">Sign in</a>
          <a href="/sign-up" className="lp-btn lp-btn-primary">Start free trial</a>
        </div>
      </div>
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

export function PhoneVideo({ demo, muted = true, onToggleSound, className = '' }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.muted = muted; }, [muted]);
  return (
    <div className={`lp-phone ${className}`}>
      <div className="lp-phone-notch" />
      <video ref={ref} src={`/demos/${demo.id}.mp4`} poster={`/demos/${demo.id}.jpg`} autoPlay muted loop playsInline preload="metadata" />
      {onToggleSound && (
        <button type="button" className="lp-sound" onClick={onToggleSound} aria-label={muted ? 'Turn sound on' : 'Mute'}>
          {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>
      )}
    </div>
  );
}

function RenderChip() {
  const [progress, setProgress] = useState(12);
  useEffect(() => {
    const timer = setInterval(() => setProgress(value => (value >= 100 ? 8 : value + 4)), 260);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="lp-chip lp-chip-render">
      <span className="lp-chip-label">{progress >= 100 ? 'Reel ready' : 'Rendering 1080×1920'}</span>
      <span className="lp-chip-bar"><i style={{ width: `${Math.min(progress, 100)}%` }} /></span>
    </div>
  );
}

function Hero({ demos }) {
  const [muted, setMuted] = useState(true);
  const demo = demos[0] ?? DEMOS[0];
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
            SocialStudio writes the story, speaks it in natural Hindi, animates every concept and renders a post-ready 9:16 reel — in minutes, not days.
          </p>
          <div className="lp-cta-row">
            <a href="/sign-up" className="lp-btn lp-btn-primary lp-btn-lg">Start free trial <ArrowRight size={16} /></a>
            <a href="#demos" className="lp-btn lp-btn-outline lp-btn-lg"><Play size={15} fill="currentColor" /> Watch demos</a>
          </div>
          <div className="lp-trust">
            <span><Check size={14} /> 2 free reels</span><span><Check size={14} /> No card required</span><span><Check size={14} /> Cancel anytime</span>
          </div>
        </div>
        <div className="lp-hero-visual">
          <div className="lp-phone-glow" />
          <PhoneVideo demo={demo} muted={muted} onToggleSound={() => setMuted(value => !value)} className="lp-phone-hero" />
          <div className="lp-chip lp-chip-a"><span className="lp-tick"><Check size={11} strokeWidth={3} /></span>Script written · 7 scenes</div>
          <div className="lp-chip lp-chip-b"><span className="lp-tick"><Check size={11} strokeWidth={3} /></span>Hindi voice · word-timed</div>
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
          <h2>Real reels. Made by SocialStudio.</h2>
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

function HowItWorks() {
  return (
    <section id="how" className="lp-section">
      <div className="lp-container">
        <div className="lp-head" data-reveal>
          <span className="lp-eyebrow">How it works</span>
          <h2>From idea to reel in four steps.</h2>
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
          <div><strong>Hindi</strong><span>& Hinglish narration</span></div>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  const packs = usePlans();
  const cards = [
    { ...TRIAL_PLAN, id: 'trial' },
    ...packs.map(plan => ({
      id: plan.id, name: plan.name, price: rupees(plan.price), mrp: plan.mrp ? rupees(plan.mrp) : null, note: 'one-time',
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
        <p className="lp-fine">Prices include GST. Every account starts with 2 free credits.</p>
      </div>
    </section>
  );
}

function Faq() {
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
          <p>Try SocialStudio free — two complete reels, no card needed.</p>
          <a href="/sign-up" className="lp-btn lp-btn-primary lp-btn-lg">Start free trial <ArrowRight size={16} /></a>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-container lp-footer-inner">
        <div><Logo /><p>AI explainer reels for creators.</p></div>
        <nav>
          <a href="#demos">Demos</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a><a href="/sign-in">Sign in</a>
        </nav>
        <p className="lp-copy">© {new Date().getFullYear()} SocialStudio. All rights reserved.</p>
      </div>
    </footer>
  );
}

export function Landing() {
  const demos = useAvailableDemos();
  useReveal(demos.length);
  useEffect(() => { document.title = 'SocialStudio — Turn any topic into a viral explainer reel'; }, []);
  return (
    <div className="lp">
      <Nav />
      <main>
        <Hero demos={demos} />
        <Marquee />
        <Demos demos={demos} />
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
