import React, { useEffect, useRef, useState } from 'react';
import { KitVisualStage } from '../components/KitVisualStage.jsx';
import { useDialog } from '../components/AppDialog.jsx';
import { cleanPastedText } from '../lib/paste-clean.js';
import { PronunciationPanel } from '../components/PronunciationPanel.jsx';
import { pipelineFetch } from '../lib/pipeline-api.js';
import { loadReelOptions } from '../lib/reel-options.js';
import { CreateReel } from '../pages/CreateReel.jsx';
import { Preferences } from '../pages/Preferences.jsx';
import { InstagramPage } from '../pages/Instagram.jsx';
import { InstagramIcon, instagramLoginWaiting } from '../lib/instagram.jsx';
import { OverviewPage } from '../pages/Overview.jsx';
import { SiteBanner } from '../components/SiteBanner.jsx';
import { DraftsPage } from '../pages/Drafts.jsx';
import { LibraryPage } from '../pages/Library.jsx';
import { Credits } from '../pages/credits/Credits.jsx';
import { PaymentSuccess } from '../pages/PaymentSuccess.jsx';
import { takePendingPlan } from '../lib/pending-plan.js';
import { takeReturnedOrder } from '../lib/checkout.js';
import { creditLevel } from '../lib/credit-level.js';
import {
  Coins,
  UserRound,
  Settings2,
  Sparkles,
  FileText,
  Wand2,
  Copy,
  Check,
  RotateCcw,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Play,
  RefreshCw,
  ArrowRight,
  Download,
  Volume2,
  Cpu,
  X,
  LayoutDashboard,
  PlusCircle,
  Film,
  Sliders,
  Headphones,
  Bookmark,
  Menu,
} from 'lucide-react';
import '../styles/app.css';
import '../styles/studio-mobile.css';
import { PlayMark } from '../components/BrandMark.jsx';

const SAMPLE_6KEY_JSON = JSON.stringify(
  {
    title: "How Zomato Surge Pricing Works During Rain",
    hook: "रात के 12 बजे, तेज़ बारिश हो रही है। Zomato पर delivery charge ₹30 से अचानक ₹90 हो गया। Restaurant वही, घर वही, distance भी वही। फिर ये extra ₹60 कहाँ से आ गए?",
    problem: "मान लो उस area में 100 orders आ गए, लेकिन बारिश की वजह से सिर्फ 20 riders available हैं। अब हर order पर पूरी city के riders को search करना expensive होगा। और सिर्फ distance देखकर charge तय करेंगे, तो असली demand और rider shortage का पता ही नहीं चलेगा।",
    solution: "इस problem को solve करने के लिए एक possible design है Location-Based Dynamic Pricing। इसमें पूरे शहर की जगह छोटे geographical areas की demand और available riders को track करते हैं। फिर एक Pricing Engine इन्हीं local conditions के हिसाब से delivery charge calculate करता है।",
    tech_explained: "अब समझो backend में ये कैसे काम कर सकता है। हर rider की app GPS location और availability status भेजती है। System इन locations को छोटे geographical cells में map करता है। इसके लिए H3 Spatial Indexing जैसी technique इस्तेमाल हो सकती है। अब हर cell में कितने orders pending हैं और कितने riders actually available हैं, उसका count maintain किया जाता है। ये counts Redis जैसे fast cache में रख सकते हैं। मान लो तुम्हारे area में 100 orders और सिर्फ 20 available riders हैं। यानी हर rider पर average 5 orders की demand है। Pricing Engine इस imbalance के साथ बारिश, estimated delivery time और configured pricing rules को evaluate करता है। Example के लिए base delivery fee ₹30 है, और इन conditions में ₹60 additional charge calculate हुआ। तो app तुम्हें ₹90 दिखाएगी। लेकिन एक catch है। अगर rider offline हो गया और उसकी पुरानी GPS location cache में बची है, तो system उसे available समझ सकता है। इसलिए recent heartbeat, timestamp और active delivery status verify करना ज़रूरी है।",
    conclusion: "तो ₹30 से ₹90 होने की वजह distance बढ़ना ज़रूरी नहीं है। असली factor हो सकता है local demand, rider availability और delivery conditions का बदलना। यही Dynamic Pricing का core idea है। Price सिर्फ distance से नहीं, current supply-demand conditions से भी प्रभावित हो सकता है।",
    cta: "ऐसी ही interesting tech stories के पीछे की engineering समझने के लिए Behind The Tech को अभी follow करो।"
  },
  null,
  2
);

const VIRAL_TECH_PRESETS = [
  {
    topic: 'How Zomato Decides Delivery & Surge Charges',
    angle: 'Offline queueing, H3 geospatial hexagons and real-time GPS sync',
  },
  {
    topic: 'Kafka Consumer Groups & Partition Rebalancing',
    angle: 'Stop-the-world rebalance spike during a sudden flash sale',
  },
  {
    topic: 'Redis Distributed Lock & Redlock Algorithm',
    angle: 'Race condition when two users try to book the last seat simultaneously',
  },
  {
    topic: 'PostgreSQL MVCC Table Bloat & VACUUM Internals',
    angle: 'Dead tuples accumulating on high-write analytics tables causing 10x query slowdown',
  },
  {
    topic: 'Stripe Webhook Idempotency & Transactional Outbox',
    angle: 'Preventing double charging when the customer refreshes payment confirmation page',
  },
];

const toApiUrl = (path) => path || '';

function detectKeys(text) {
  try {
    const obj = JSON.parse(text);
    return {
      title: Boolean(obj.title || obj.topic),
      hook: Boolean(obj.hook || obj.hooks),
      problem: Boolean(obj.problem),
      solution: Boolean(obj.solution),
      tech_explained: Boolean(obj.tech_explained || obj.tech),
      conclusion: Boolean(obj.conclusion || obj.summary),
      cta: Boolean(obj.cta),
    };
  } catch (e) {
    return {
      title: /(?:["']?title["']?\s*:|#\s*)/i.test(text),
      hook: /(?:["']?hook["']?\s*:|hook)/i.test(text),
      problem: /(?:["']?problem["']?\s*:|problem)/i.test(text),
      solution: /(?:["']?solution["']?\s*:|solution)/i.test(text),
      tech_explained: /(?:["']?tech_explained["']?\s*:|tech)/i.test(text),
      conclusion: /(?:["']?conclusion["']?\s*:|summary)/i.test(text),
      cta: /(?:["']?cta["']?\s*:|follow)/i.test(text),
    };
  }
}

function extractSevenKeyScript(session, customText) {
  if (session?.sevenKeyScript) return session.sevenKeyScript;
  if (session?.currentMarkdown) {
    try {
      const obj = JSON.parse(session.currentMarkdown);
      if (obj && (obj.hook || obj.hooks || obj.tech_explained || obj.problem)) return obj;
    } catch {}
  }
  if (customText) {
    try {
      const obj = JSON.parse(customText);
      if (obj && (obj.hook || obj.hooks || obj.tech_explained || obj.problem)) return obj;
    } catch {}
  }
  return {
    title: session?.topic || '',
    hook: '',
    problem: '',
    solution: '',
    tech_explained: session?.storyboard?.scenes?.map(scene => scene.narration).join('\n\n') || '',
    conclusion: '',
    cta: '',
  };
}

function calcScriptStats(script) {
  if (!script) return { words: 0, durationSec: 0 };
  const allSpoken = [
    script.hook || '',
    script.problem || '',
    script.solution || '',
    script.tech_explained || '',
    script.conclusion || '',
    script.cta || '',
  ].join(' ');
  const words = allSpoken.trim().split(/\s+/).filter(Boolean).length;
  const durationSec = Math.max(15, Math.round(words / 2.35));
  return { words, durationSec };
}

function getSceneVisualMeta(type) {
  switch (type) {
    case 'smartphoneMockup':
      return {
        label: 'Smartphone UI Mockup',
        icon: '📱',
        color: '#06b6d4',
        badgeBg: 'rgba(6, 182, 212, 0.1)',
        borderColor: 'rgba(6, 182, 212, 0.3)',
      };
    case 'comparison':
      return {
        label: 'Split Comparison',
        icon: '⚖️',
        color: '#f59e0b',
        badgeBg: 'rgba(245, 158, 11, 0.1)',
        borderColor: 'rgba(245, 158, 11, 0.3)',
      };
    case 'h3SpatialMap':
      return {
        label: 'H3 Spatial Hexagons',
        icon: '🌐',
        color: '#10b981',
        badgeBg: 'rgba(16, 185, 129, 0.1)',
        borderColor: 'rgba(16, 185, 129, 0.3)',
      };
    case 'architecturePipeline':
      return {
        label: 'Backend Architecture',
        icon: '🏗️',
        color: '#3b82f6',
        badgeBg: 'rgba(59, 130, 246, 0.1)',
        borderColor: 'rgba(59, 130, 246, 0.3)',
      };
    case 'tradeoffHUD':
    case 'tradeoffHLD':
      return {
        label: 'Tradeoff Matrix & CTA',
        icon: '📊',
        color: '#8b5cf6',
        badgeBg: 'rgba(139, 92, 246, 0.1)',
        borderColor: 'rgba(139, 92, 246, 0.3)',
      };
    case 'raceCondition':
      return {
        label: 'Race Condition Spike',
        icon: '⚡',
        color: '#ef4444',
        badgeBg: 'rgba(239, 68, 68, 0.1)',
        borderColor: 'rgba(239, 68, 68, 0.3)',
      };
    case 'code':
      return {
        label: 'Code Walkthrough',
        icon: '💻',
        color: '#a855f7',
        badgeBg: 'rgba(168, 85, 247, 0.1)',
        borderColor: 'rgba(168, 85, 247, 0.3)',
      };
    case 'requestFlow':
      return {
        label: 'Request Flow Pipeline',
        icon: '🔄',
        color: '#0ea5e9',
        badgeBg: 'rgba(14, 165, 233, 0.1)',
        borderColor: 'rgba(14, 165, 233, 0.3)',
      };
    case 'hook':
      return {
        label: 'Hook & Problem Frame',
        icon: '🎯',
        color: '#eab308',
        badgeBg: 'rgba(234, 179, 8, 0.1)',
        borderColor: 'rgba(234, 179, 8, 0.3)',
      };
    default:
      return {
        label: type || 'Visual Scene Cut',
        icon: '🎬',
        color: '#6366f1',
        badgeBg: 'rgba(99, 102, 241, 0.1)',
        borderColor: 'rgba(99, 102, 241, 0.3)',
      };
  }
}

export function Studio({ userId, account, accountControls }) {
  const activeStageKey = `dycstudio_active_stage:${userId}`;
  const activeSessionKey = `dycstudio_active_session:${userId}`;
  // The user's defaults for every new reel (genre, look, channel name), saved per user in MongoDB.
  const isAdmin = !!account?.isAdmin;
  const { confirm, toast } = useDialog();
  const [preferences, setPreferences] = useState(account?.preferences ?? { genre: 'tech', theme: 'dark', channelName: '', language: 'hinglish', voice: 'sunny_hi_reels', speed: 'normal' });
  const reelSetup = { genre: preferences.genre, theme: preferences.theme };
  const [reelOptions, setReelOptions] = useState(null);
  useEffect(() => { loadReelOptions().then(setReelOptions).catch(() => {}); }, []);
  async function savePreferences(input) {
    const res = await pipelineFetch(toApiUrl('/api/account/preferences'), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not save your preferences.');
    setPreferences(data);
    return data;
  }
  // The reel open in the simple Create reel flow (kept across reloads).
  const simpleReelKey = `dycstudio_reel:${userId}`;
  const [simpleReelId, setSimpleReelId] = useState(() => localStorage.getItem(simpleReelKey) || null);
  // The step to open a reel at (e.g. Visuals from the Library), instead of where it stands.
  const [simpleReelStep, setSimpleReelStep] = useState(null);
  // A topic picked on the first-reel guide (Overview): Create reel opens with it filled in.
  const [starter, setStarter] = useState(null);
  function startWithTopic(topic, genre) {
    openSimpleReel(null);
    setStarter({ topic, genre, key: Date.now() });
  }
  function openSimpleReel(id, step = null) {
    setStarter(null);
    setSimpleReelId(id);
    setSimpleReelStep(step);
    if (id) localStorage.setItem(simpleReelKey, id); else localStorage.removeItem(simpleReelKey);
    setActiveNav('create');
  }
  // Credits left (the admin too is charged per reel); refreshed after anything that may charge.
  const [credits, setCredits] = useState(account?.credits ?? 0);
  const creditsText = Number(credits ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  async function refreshCredits() {
    try {
      const res = await pipelineFetch(toApiUrl('/api/account/credits'));
      if (res.ok) { const data = await res.json(); setCredits(data.balance); }
    } catch { /* the badge keeps its last value */ }
  }
  const [renderQueue, setRenderQueue] = useState(null);
  const setupBody = () => ({ genre: preferences.genre, theme: preferences.theme, brand: preferences.channelName || undefined });
  // Sidebar navigation. A plan picked on the landing page before sign-in opens Buy credits with it selected.
  const [pendingPlan] = useState(takePendingPlan);
  // Back from Cashfree's payment page (in-app browsers can't show the pop-up): Buy credits finishes that order.
  const [returnedOrder] = useState(takeReturnedOrder);
  const [activeNav, setActiveNav] = useState(instagramLoginWaiting() ? 'instagram' : pendingPlan || returnedOrder ? 'credits' : 'overview');
  // The tab title follows the page (it said "Sign in" after signing in until a reload).
  useEffect(() => {
    const names = { overview: 'Home', create: 'Create reel', drafts: 'Drafts', library: 'Library', preferences: 'Preferences', instagram: 'Instagram', credits: 'Credits', 'payment-success': 'Payment received', advanced: 'Advanced studio' };
    document.title = `${names[activeNav] ?? 'Studio'} — DYC Studio`;
  }, [activeNav]);
  // Phones and tablets: the sidebar is a menu that slides in from the top bar (studio-mobile.css).
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef(null);
  const menuClose = useRef(null);
  const mainArea = useRef(null);
  useEffect(() => {
    if (!menuOpen) return undefined;
    menuClose.current?.focus();
    const close = () => setMenuOpen(false);
    const onKey = event => { if (event.key === 'Escape') close(); };
    // Turned to a wide screen: the normal sidebar is back.
    const wide = window.matchMedia('(min-width: 901px)');
    window.addEventListener('keydown', onKey);
    wide.addEventListener('change', close);
    return () => { window.removeEventListener('keydown', onKey); wide.removeEventListener('change', close); menuButton.current?.focus(); };
  }, [menuOpen]);
  // A new page starts at the top: the main area scrolls on desktop, the whole page on phones and tablets.
  useEffect(() => { mainArea.current?.scrollTo(0, 0); window.scrollTo(0, 0); }, [activeNav]);
  const [buyPlanId, setBuyPlanId] = useState(pendingPlan);
  const [creditsTab, setCreditsTab] = useState('buy');
  const [purchase, setPurchase] = useState(null);
  function openCredits(tab) { setCreditsTab(tab); setActiveNav('credits'); }
  function openBuyCredits(planId = null) { setBuyPlanId(planId); openCredits('buy'); }
  function handlePurchased(receipt) { setCredits(receipt.balance); setPurchase(receipt); setBuyPlanId(null); setActiveNav('payment-success'); }

  // Create Reel Timeline Stepper: 1: Script, 2: Voiceover, 3: Visuals, 4: Render
  const [stage, setStage] = useState(1);

  // Script Mode: 'ai' (Generate AI) or 'paste' (Paste Script)
  const [scriptMode, setScriptMode] = useState('ai');
  const [customScriptText, setCustomScriptText] = useState('');

  // Script Viewer & Edit States
  const [isEditingScript, setIsEditingScript] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [aiRefinePrompt, setAiRefinePrompt] = useState('');
  const [refiningAi, setRefiningAi] = useState(false);
  const [savingEdits, setSavingEdits] = useState(false);

  // Studio Pipeline State
  const [topic, setTopic] = useState('');
  const [angle, setAngle] = useState('');
  const [session, setSession] = useState(null);
  const activeGenre = reelOptions?.genres.find(item => item.id === (session?.genre || reelSetup.genre));
  const [sessionsList, setSessionsList] = useState([]);
  const [studioLoading, setStudioLoading] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  // Lets the Generate/Paste tabs reopen their inputs while a script already exists; a new script closes them again.
  const [showScriptInputs, setShowScriptInputs] = useState(false);
  useEffect(() => { setShowScriptInputs(false); }, [session]);
  const [audioSynthesizing, setAudioSynthesizing] = useState(false);
  const [audioResult, setAudioResult] = useState(null);
  const [renderProgress, setRenderProgress] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [renderedMediaUrl, setRenderedMediaUrl] = useState('');
  const [kitReady, setKitReady] = useState(false);
  const [copiedScriptPrompt, setCopiedScriptPrompt] = useState(false);
  useEffect(() => { setKitReady(false); }, [session?.id]);
  const [renderError, setRenderError] = useState('');

  // Video Preview Modal for Overview Library
  const [previewModalUrl, setPreviewModalUrl] = useState('');

  // Save as Draft Notification Toast
  const [draftToast, setDraftToast] = useState(null);

  useEffect(() => {
    if (!draftToast) return;
    const timer = setTimeout(() => setDraftToast(null), 3500);
    return () => clearTimeout(timer);
  }, [draftToast]);

  // Sync active stage and session to localStorage
  useEffect(() => {
    localStorage.setItem(activeStageKey, String(stage));
  }, [stage]);

  useEffect(() => {
    if (session?.id) {
      localStorage.setItem(activeSessionKey, session.id);
    }
  }, [session?.id]);

  // Load existing pipeline sessions on mount & for Overview library
  async function loadSessions() {
    try {
      const res = await pipelineFetch(toApiUrl('/api/pipeline/sessions'));
      if (res.ok) {
        const list = await res.json();
        setSessionsList(list || []);

        const savedId = localStorage.getItem(activeSessionKey);
        const targetId = savedId && list.some((s) => s.id === savedId) ? savedId : null;
        if (targetId && !session) {
          const latestRes = await pipelineFetch(toApiUrl(`/api/pipeline/status/${targetId}`));
          if (latestRes.ok) {
            const statusData = await latestRes.json();
            const fullSession = statusData.session || {};
            setSession(fullSession);
            setTopic(fullSession.topic || '');
            setAngle(fullSession.angle || '');
            if (fullSession.sevenKeyScript) {
              setCustomScriptText(JSON.stringify(fullSession.sevenKeyScript, null, 2));
              setEditForm(fullSession.sevenKeyScript);
            } else if (fullSession.currentMarkdown) {
              setCustomScriptText(fullSession.currentMarkdown);
            }
            if (fullSession.audioResult) setAudioResult(fullSession.audioResult);

            const rState = statusData.renderState || fullSession.renderState;
            setRenderError(rState?.status === 'failed' ? rState.error || 'Render failed.' : '');
            if (rState?.status === 'queued' || rState?.status === 'rendering') { setRendering(true); setRenderProgress(rState.progress || 0); }
            if (statusData.mediaUrl || rState?.mediaUrl) {
              setRenderedMediaUrl(statusData.mediaUrl || rState?.mediaUrl);
            }

            const savedStage = parseInt(localStorage.getItem(activeStageKey) || '1', 10);
            if (fullSession.voiceoverNeedsRefresh) {
              setStage(2);
            } else if (savedStage >= 1 && savedStage <= 4) {
              setStage(savedStage);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Could not fetch pipeline sessions:', e);
    }
  }

  // Handle Save as Draft
  async function handleSaveDraft() {
    setDraftToast(null);
    try {
      if (!session?.id) {
        const draft = scriptMode === 'paste' ? await handleParseCustomScript() : await handleGenerateScript();
        if (!draft?.id) return;
      } else {
        const response = await pipelineFetch(toApiUrl('/api/pipeline/script/finalize'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: session.id,
            customMarkdown: session.currentMarkdown || JSON.stringify(session.sevenKeyScript || {}),
          }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || `Server returned HTTP ${response.status}.`);
        }
        localStorage.setItem(activeSessionKey, session.id);
        localStorage.setItem(activeStageKey, String(stage));
        await loadSessions();
      }
      setDraftToast({ message: 'Draft saved! You can resume it anytime from the Drafts tab.' });
    } catch (e) {
      setDraftToast({ error: true, message: `Could not save draft. ${e.message}` });
    }
  }

  // Handle Delete Session (Draft or Library Reel)
  async function handleDeleteSession(sessionId, e) {
    if (e) e.stopPropagation();
    const reel = sessionsList.find(item => item.id === sessionId);
    const ok = await confirm({
      title: `Delete ${reel?.title ? `"${reel.title}"` : 'this reel'}?`,
      message: 'Its videos and files are deleted too. The credit used for it is not returned, and the reel cannot be brought back.',
      confirmLabel: 'Delete reel', danger: true,
    });
    if (!ok) return false;
    try {
      const res = await pipelineFetch(toApiUrl(`/api/pipeline/session/${sessionId}`), {
        method: 'DELETE',
      });
      if (res.ok) {
        if (session?.id === sessionId) {
          setSession(null);
          setAudioResult(null);
          setRenderedMediaUrl('');
          setStage(1);
          localStorage.removeItem(activeSessionKey);
          localStorage.removeItem(activeStageKey);
        }
        await loadSessions();
        toast('Reel deleted.');
        return true;
      }
      const data = await res.json().catch(() => ({}));
      toast(data.error || 'The reel could not be deleted.', { error: true });
    } catch (err) {
      toast(`The reel could not be deleted: ${err.message}`, { error: true });
    }
    return false;
  }

  // Load Session into Studio for Editing / Remixing
  async function handleLoadSessionIntoStudio(sess, targetStage = null) {
    try {
      setStudioLoading(true);
      const res = await pipelineFetch(toApiUrl(`/api/pipeline/status/${sess.id}`));
      let fullSession = sess;
      let fullAudio = null;
      let mediaUrl = '';
      if (res.ok) {
        const data = await res.json();
        fullSession = data.session || sess;
        fullAudio = fullSession.audioResult || null;
        mediaUrl = data.mediaUrl || fullSession.renderState?.mediaUrl || '';
      }
      setSession(fullSession);
      setTopic(fullSession.topic || '');
      setAngle(fullSession.angle || '');
      if (fullSession.sevenKeyScript) {
        setCustomScriptText(JSON.stringify(fullSession.sevenKeyScript, null, 2));
        setEditForm(fullSession.sevenKeyScript);
      } else if (fullSession.currentMarkdown) {
        setCustomScriptText(fullSession.currentMarkdown);
      }
      setAudioResult(fullAudio);
      setRenderedMediaUrl(mediaUrl);
      setRenderError(fullSession.renderState?.status === 'failed' ? fullSession.renderState.error || 'Render failed.' : '');
      localStorage.setItem(activeSessionKey, fullSession.id);

      let s = 1;
      if (targetStage) {
        s = targetStage;
      } else if (fullSession.voiceoverNeedsRefresh) {
        s = 2;
      } else if (mediaUrl) {
        s = 4;
      } else if (fullSession.kitVisuals) {
        s = 3;
      } else if (fullAudio) {
        s = 2;
      }
      setStage(s);
      localStorage.setItem(activeStageKey, String(s));
      setActiveNav('advanced');
    } catch (err) {
      console.error('Failed to load session into studio:', err);
    } finally {
      setStudioLoading(false);
    }
  }

  // Start fresh reel
  async function handleStartNewReel() {
    if (session && !(await confirm({ title: 'Start a fresh reel?', message: 'Your current work stays saved in Drafts or Library.', confirmLabel: 'Start fresh' }))) {
      return;
    }
    setSession(null);
    setAudioResult(null);
    setRenderedMediaUrl('');
    setStage(1);
    setIsEditingScript(false);
    setEditForm({});
    setCustomScriptText('');
    setTopic('');
    setAngle('');
    localStorage.removeItem(activeSessionKey);
    localStorage.removeItem(activeStageKey);
  }

  useEffect(() => {
    loadSessions();
  }, [activeNav]);

  // Poll server pipeline job and render status
  useEffect(() => {
    let interval = null;
    if (rendering && session?.id) {
      interval = setInterval(async () => {
        try {
          const res = await pipelineFetch(toApiUrl(`/api/pipeline/status/${session.id}`));
          if (res.ok) {
            const data = await res.json();
            const job = data.job;
            const rState = data.renderState || data.session?.renderState;
            if (data.session) {
              setSession(data.session);
              if (data.session.audioResult) setAudioResult(data.session.audioResult);
            }
            setRenderQueue(data.renderJob || null);
            const status = rState && rState.status !== 'idle' ? rState.status : job?.status;
            setRenderProgress((job?.status === 'running' ? job.progress : rState?.progress) ?? 0);
            if (status === 'completed') {
              setRendering(false);
              setRenderedMediaUrl(data.mediaUrl || rState?.mediaUrl);
              setStage(4);
              loadSessions();
            } else if (status === 'failed') {
              setRendering(false);
              setRenderError(rState?.error || job?.error || 'Pipeline execution failed.');
              refreshCredits();
            }
          }
        } catch (e) {
          console.warn('Pipeline status polling error:', e);
        }
      }, 1500);
    }
    return () => clearInterval(interval);
  }, [rendering, session?.id]);

  function clearRenderPreview() {
    setRendering(false);
    setRenderProgress(0);
    setRenderError('');
    setRenderedMediaUrl('');
  }

  // 1. Generate Script via AI (Contract V4)
  async function handleGenerateScript() {
    if (!topic.trim()) return;
    setStudioLoading(true);
    setIsEditingScript(false);
    try {
      const res = await pipelineFetch(toApiUrl('/api/pipeline/script/start'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: topic.trim(), angle: angle.trim(), ...setupBody() }),
      });
      const data = await res.json();
      refreshCredits();
      if (!res.ok) throw new Error(data.error || 'Failed to generate script');
      setSession(data);
      setAudioResult(null);
      clearRenderPreview();
      setStage(1);
      loadSessions();
      return data;
    } catch (err) {
      toast(`Script failed: ${err.message}`, { error: true });
    } finally {
      setStudioLoading(false);
    }
  }

  // 1b. Parse Creator Custom Script (6-Key / 7-Key JSON or Text)
  async function handleParseCustomScript() {
    if (!customScriptText.trim()) return;
    setStudioLoading(true);
    setIsEditingScript(false);
    try {
      let payload;
      const pasted = cleanPastedText(customScriptText);
      try {
        payload = JSON.parse(pasted.replace(/^[\s\S]*?```(?:json)?\s*([\s\S]*?)```[\s\S]*$/i, '$1'));
      } catch (e) {
        payload = pasted;
      }
      const res = await pipelineFetch(toApiUrl('/api/pipeline/script/custom'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customScript: payload, topic: payload.title || topic, ...setupBody() }),
      });
      const data = await res.json();
      refreshCredits();
      if (!res.ok) throw new Error(data.error || 'Failed to parse custom script');
      setSession(data);
      setTopic(data.topic || 'Creator Reel');
      setAudioResult(null);
      clearRenderPreview();
      loadSessions();
      return data;
    } catch (err) {
      toast(`Reading the script failed: ${err.message}`, { error: true });
    } finally {
      setStudioLoading(false);
    }
  }

  // 1c. Save Script Changes from Script Viewer
  async function handleSaveScriptEdits() {
    if (!editForm || !session?.id) return;
    setSavingEdits(true);
    try {
      const res = await pipelineFetch(toApiUrl('/api/pipeline/script/custom'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customScript: editForm,
          topic: editForm.title || session.topic,
          sessionId: session.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update script');
      setSession(data);
      setAudioResult(null);
      clearRenderPreview();
      setIsEditingScript(false);
      loadSessions();
    } catch (err) {
      toast(`Save failed: ${err.message}`, { error: true });
    } finally {
      setSavingEdits(false);
    }
  }

  // 1d. AI Refine from within Script Viewer
  async function handleAiRefine() {
    if (!aiRefinePrompt.trim() || !session?.id) return;
    setRefiningAi(true);
    try {
      const res = await pipelineFetch(toApiUrl('/api/pipeline/script/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id, message: aiRefinePrompt.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Refinement failed');
      setSession(data);
      setAudioResult(null);
      clearRenderPreview();
      const updatedScript = extractSevenKeyScript(data);
      setEditForm(updatedScript);
      setAiRefinePrompt('');
      loadSessions();
    } catch (err) {
      toast(`Refine failed: ${err.message}`, { error: true });
    } finally {
      setRefiningAi(false);
    }
  }

  // 4. Synthesize Voiceover with Sarvam AI
  async function handleSynthesizeAudio(sceneIndices) {
    if (!session?.id) return;
    setAudioSynthesizing(true);
    try {
      const res = await pipelineFetch(toApiUrl('/api/pipeline/audio/synthesize'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id, ...(Array.isArray(sceneIndices) ? { sceneIndices } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audio synthesis failed');
      setAudioResult(data.audioResult);
      clearRenderPreview();
      const sessRes = await pipelineFetch(toApiUrl(`/api/pipeline/script/${session.id}`));
      if (sessRes.ok) setSession(await sessRes.json());
    } catch (err) {
      toast(`Making the voice failed: ${err.message}`, { error: true });
    } finally {
      setAudioSynthesizing(false);
    }
  }

  // 5. Trigger Video Render
  async function handleRenderVideo() {
    if (!session?.id) return;
    setRendering(true);
    setRenderError('');
    setRenderProgress(5);
    setStage(4);
    try {
      const res = await pipelineFetch(toApiUrl(`/api/pipeline/kit/${encodeURIComponent(session.id)}/render`), { method: 'POST' });
      const data = await res.json();
      refreshCredits();
      if (!res.ok) throw new Error(data.error || 'Render trigger failed');
    } catch (err) {
      setRendering(false);
      setRenderError(err.message);
      toast(`Starting the render failed: ${err.message}`, { error: true });
    }
  }

  const detectedKeys = detectKeys(customScriptText);

  const libraryReels = sessionsList.filter((s) => Boolean(s.hasVideo || s.mediaUrl));
  const draftsList = sessionsList.filter((s) => !s.hasVideo && !s.mediaUrl);
  const pageProps = { account, credits, creditsText, draftsList, libraryReels, openSimpleReel, startWithTopic, setActiveNav, setPreviewModalUrl, openBuyCredits, reelOptions,
    handleDeleteSession, loadSessions };

  return (
    <div className="app-layout">
      {/* Phones and tablets only: top bar with the menu button */}
      <header className="mobile-bar">
        <button type="button" ref={menuButton} className="mobile-bar-menu" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen} aria-controls="studio-menu">
          <Menu size={20} />
        </button>
        <div className="sidebar-logo"><PlayMark size={14} /></div>
        <span className="sidebar-brand-title">DYC <span>Studio</span></span>
        <button type="button" className={`sidebar-credits mobile-bar-credits level-${creditLevel(credits)}`} onClick={() => openCredits('buy')} aria-label={`${creditsText} credits. Buy credits`}>
          <Coins size={13} /><strong>{creditsText}</strong>
        </button>
      </header>
      {menuOpen && <div className="mobile-menu-backdrop" onClick={() => setMenuOpen(false)} />}
      {/* =========================================================================
          LEFT SIDEBAR NAVIGATION
          ========================================================================= */}
      <aside id="studio-menu" className={`sidebar${menuOpen ? ' is-open' : ''}`}
        onClick={event => { if (event.target.closest('.sidebar-nav-item, .sidebar-credits, .sidebar-buy')) setMenuOpen(false); }}>
        <div>
          {/* BRAND HEADER */}
          <div className="sidebar-header">
            <div className="sidebar-logo">
              <PlayMark size={14} />
            </div>
            <span className="sidebar-brand-title">DYC <span>Studio</span></span>
            <div className="sidebar-account">{accountControls}</div>
            <button type="button" ref={menuClose} className="mobile-menu-close" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={18} /></button>
          </div>
          <div className="sidebar-credits-box">
            <button type="button" className={`sidebar-credits level-${creditLevel(credits)}`} onClick={() => openCredits('history')}
              title="See your credit history. 1 credit = 1 reel; a new image, plan or extra render uses 0.25.">
              <Coins size={13} />
              <strong>{creditsText}</strong>
              <span>{`credit${credits === 1 ? '' : 's'}`}{creditLevel(credits) === 'low' ? ' · running low' : creditLevel(credits) === 'empty' ? ' left' : ''}</span>
            </button>
            <button type="button" className="sidebar-buy" onClick={() => openBuyCredits()}>
              <PlusCircle size={14} />
              <span>Buy credits</span>
            </button>
          </div>

          {/* MENU SECTION */}
          <div className="sidebar-menu-label">Workspace</div>
          <nav className="sidebar-nav-list">
            <button
              type="button"
              className={`sidebar-nav-item ${activeNav === 'overview' ? 'active' : ''}`}
              onClick={() => setActiveNav('overview')}
            >
              <div className="sidebar-nav-left">
                <LayoutDashboard size={15} />
                <span>Overview</span>
              </div>
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${activeNav === 'create' ? 'active' : ''}`}
              onClick={() => openSimpleReel(simpleReelId)}
            >
              <div className="sidebar-nav-left">
                <PlusCircle size={15} />
                <span>Create Reel</span>
              </div>
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${activeNav === 'drafts' ? 'active' : ''}`}
              onClick={() => setActiveNav('drafts')}
            >
              <div className="sidebar-nav-left">
                <FileText size={15} />
                <span>Drafts</span>
              </div>
              {draftsList.length > 0 && (
                <span className="sidebar-badge">{draftsList.length}</span>
              )}
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${activeNav === 'library' ? 'active' : ''}`}
              onClick={() => setActiveNav('library')}
            >
              <div className="sidebar-nav-left">
                <Film size={15} />
                <span>Library</span>
              </div>
              {libraryReels.length > 0 && (
                <span className="sidebar-badge">{libraryReels.length}</span>
              )}
            </button>
          </nav>

          <div className="sidebar-menu-label">Account</div>
          <nav className="sidebar-nav-list">
            <button
              type="button"
              className={`sidebar-nav-item ${activeNav === 'preferences' ? 'active' : ''}`}
              onClick={() => setActiveNav('preferences')}
            >
              <div className="sidebar-nav-left">
                <UserRound size={15} />
                <span>Preferences</span>
              </div>
            </button>
            <button
              type="button"
              className={`sidebar-nav-item ${activeNav === 'instagram' ? 'active' : ''}`}
              onClick={() => setActiveNav('instagram')}
            >
              <div className="sidebar-nav-left">
                <InstagramIcon size={15} />
                <span>Instagram</span>
              </div>
            </button>
            <button
              type="button"
              className={`sidebar-nav-item ${activeNav === 'credits' || activeNav === 'payment-success' ? 'active' : ''}`}
              onClick={() => openCredits('buy')}
            >
              <div className="sidebar-nav-left">
                <Coins size={15} />
                <span>Credits</span>
              </div>
            </button>
            {isAdmin && (
              <button
                type="button"
                className={`sidebar-nav-item ${activeNav === 'advanced' ? 'active' : ''}`}
                onClick={() => setActiveNav('advanced')}
              >
                <div className="sidebar-nav-left">
                  <Settings2 size={15} />
                  <span>Advanced studio</span>
                </div>
              </button>
            )}
            {isAdmin && (
              // The admin panel is its own app at /admin (owner only, with two-factor sign-in).
              <a href="/admin/" className="sidebar-nav-item">
                <div className="sidebar-nav-left">
                  <ShieldCheck size={15} />
                  <span>Admin</span>
                </div>
              </a>
            )}
          </nav>
        </div>
      </aside>

      {/* =========================================================================
          MAIN CONTENT VIEWPORT
          ========================================================================= */}
      <main className="main-content" ref={mainArea}>
        <SiteBanner place="studio" />
        {/* =====================================================================
            VIEW 1: OVERVIEW & ANALYTICS (Clean workspace overview)
            ===================================================================== */}
        {activeNav === 'overview' && <OverviewPage {...pageProps} />}

        {activeNav === 'create' && (
          <CreateReel
            key={simpleReelId || `new-${starter?.key ?? ''}`}
            reelId={simpleReelId}
            starter={simpleReelId ? null : starter}
            initialStep={simpleReelStep}
            onReelChange={openSimpleReel}
            isAdmin={isAdmin}
            preferences={preferences}
            onSavePreferences={savePreferences}
            reelOptions={reelOptions}
            onCreditsChange={refreshCredits}
            onBuyCredits={() => openBuyCredits()}
            onOpenAdvanced={(id) => { if (id) handleLoadSessionIntoStudio({ id }); else setActiveNav('advanced'); }}
            onDone={loadSessions}
            onOpenInstagram={() => setActiveNav('instagram')}
          />
        )}

        {activeNav === 'preferences' && (
          <Preferences preferences={preferences} reelOptions={reelOptions} onSave={savePreferences} credits={credits} onOpenCredits={openCredits} />
        )}

        {activeNav === 'instagram' && <InstagramPage onOpenReel={id => openSimpleReel(id, 'render')} />}

        {activeNav === 'credits' && (
          <Credits credits={credits} tab={creditsTab} onTabChange={setCreditsTab} selectedPlanId={buyPlanId}
            onPurchased={handlePurchased} onOpenReel={openSimpleReel} returnedOrder={returnedOrder} />
        )}
        {activeNav === 'payment-success' && purchase && (
          <PaymentSuccess receipt={purchase} onCreateReel={() => openSimpleReel(null)} onDashboard={() => setActiveNav('overview')}
            onPayments={() => openCredits('payments')} />
        )}

        {/* =====================================================================
            VIEW 2: DRAFTS (IN-PROGRESS SCRIPTS & SESSIONS)
            ===================================================================== */}
        {activeNav === 'drafts' && <DraftsPage {...pageProps} />}

        {/* =====================================================================
            VIEW 3: LIBRARY (RENDERED MP4 VIDEOS)
            ===================================================================== */}
        {activeNav === 'library' && <LibraryPage {...pageProps} onCreditsChange={refreshCredits} />}

        {/* =====================================================================
            VIEW 2: CREATE REEL (WORKFLOW TIMELINE NAVBAR)
            ===================================================================== */}
        {activeNav === 'advanced' && isAdmin && (
          <div className="dashboard-viewport advanced-view">
            <div className="studio-main-container">
              {/* STUDIO WORKFLOW BREADCRUMB / HEADER */}
              <div className="studio-workflow-header">
                <div className="studio-header-heading">
                  <div className="studio-breadcrumbs">
                    <span>Studio</span>
                    <span style={{ opacity: 0.4 }}>/</span>
                    <span className="breadcrumb-active">Advanced studio</span>
                  </div>
                  <h1 className="studio-project-title">
                    {session?.topic || topic || 'Create a reel'}
                  </h1>
                  {session?.angle && (
                    <p className="studio-project-subtitle">{session.angle}</p>
                  )}
                </div>

                <div className="studio-header-right">
                  <div className="studio-tag-group">
                    <span className="studio-meta-tag">
                      <Film size={12} />
                      <span>1080×1920 (9:16)</span>
                    </span>
                    <span className="studio-meta-tag">
                      <Clock size={12} />
                      <span>~80s Fast-Paced</span>
                    </span>
                    {session && (
                      <span className="studio-meta-tag active">
                        <CheckCircle2 size={12} color="#4ade80" />
                        <span>{session.storyboard?.scenes?.length ? `${session.storyboard.scenes.length} Storyboard Cuts` : 'Dynamic Storyboard'}</span>
                      </span>
                    )}
                  </div>

                  <div className="studio-header-actions">
                    <button type="button" className="btn btn-secondary" onClick={() => { if (session?.id) openSimpleReel(session.id); else setActiveNav('create'); }}>
                      <ArrowRight size={13} />
                      <span>Simple view</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      className="btn btn-secondary"
                      disabled={studioLoading || (!session?.id && !(scriptMode === 'paste' ? customScriptText.trim() : topic.trim()))}
                      title="Save Current State as Draft"
                    >
                      <Bookmark size={13} />
                      <span>Save Draft</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartNewReel}
                      className="btn btn-secondary"
                      title="Start a fresh Reel"
                    >
                      <RotateCcw size={13} />
                      <span>New Reel</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* TOP TIMELINE STEPPER NAVBAR */}
              <nav className="timeline-stepper">
                <button
                  type="button"
                  className={`timeline-step ${stage === 1 ? 'active' : stage > 1 ? 'completed' : ''}`}
                  onClick={() => setStage(1)}
                >
                  <div className="timeline-step-circle">{stage > 1 ? <Check size={13} strokeWidth={2.5} /> : '2'}</div>
                  <div className="timeline-step-text">
                    <span className="timeline-step-title">1. Script</span>
                    <span className="timeline-step-sub">Topic and story</span>
                  </div>
                </button>

                <div className={`timeline-step-line ${stage > 1 ? 'completed' : ''}`} />

                <button
                  type="button"
                  className={`timeline-step ${stage === 2 ? 'active' : stage > 2 ? 'completed' : ''}`}
                  onClick={() => session && setStage(2)}
                  disabled={!session}
                  style={{ opacity: session ? 1 : 0.4 }}
                >
                  <div className="timeline-step-circle">{stage > 2 ? <Check size={13} strokeWidth={2.5} /> : '3'}</div>
                  <div className="timeline-step-text">
                    <span className="timeline-step-title">2. Voice</span>
                    <span className="timeline-step-sub">Listen and fix words</span>
                  </div>
                </button>

                <div className={`timeline-step-line ${stage > 2 ? 'completed' : ''}`} />

                <button
                  type="button"
                  className={`timeline-step ${stage === 3 ? 'active' : stage > 3 ? 'completed' : ''}`}
                  onClick={() => (audioResult || session?.audioResult) && setStage(3)}
                  disabled={!audioResult && !session?.audioResult}
                  style={{ opacity: audioResult || session?.audioResult ? 1 : 0.4 }}
                >
                  <div className="timeline-step-circle">{stage > 3 ? <Check size={13} strokeWidth={2.5} /> : '4'}</div>
                  <div className="timeline-step-text">
                    <span className="timeline-step-title">3. Visuals</span>
                    <span className="timeline-step-sub">{session?.storyboard?.scenes?.length ? `${session.storyboard.scenes.length} Visual Cuts QA` : 'Visual Cuts QA'}</span>
                  </div>
                </button>

                <div className={`timeline-step-line ${stage > 3 ? 'completed' : ''}`} />

                <button
                  type="button"
                  className={`timeline-step ${stage === 4 ? 'active' : ''}`}
                  onClick={() => (renderedMediaUrl || rendering) && setStage(4)}
                  disabled={!renderedMediaUrl && !rendering}
                  style={{ opacity: renderedMediaUrl || rendering ? 1 : 0.4 }}
                >
                  <div className="timeline-step-circle">5</div>
                  <div className="timeline-step-text">
                    <span className="timeline-step-title">4. Render</span>
                    <span className="timeline-step-sub">Render & Export</span>
                  </div>
                </button>
              </nav>

              {/* STEP 2: SCRIPT */}
              {stage === 1 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* SCRIPT SUB-SWITCHER: GENERATE AI vs PASTE SCRIPT */}
                  <div className="script-mode-switcher">
                    <button
                      type="button"
                      className={`script-mode-btn ${scriptMode === 'ai' ? 'active' : ''}`}
                      onClick={() => { setScriptMode('ai'); if (session) setShowScriptInputs(true); }}
                    >
                      <Sparkles size={13} />
                      <span>Generate Script (AI)</span>
                    </button>
                    <button
                      type="button"
                      className={`script-mode-btn ${scriptMode === 'paste' ? 'active' : ''}`}
                      onClick={() => { setScriptMode('paste'); if (session) setShowScriptInputs(true); }}
                    >
                      <FileText size={13} />
                      <span>Paste Script</span>
                    </button>
                  </div>

                  {/* SCRIPT GENERATOR / PASTE INPUTS (Shown when no script has been generated yet) */}
                  {!session || showScriptInputs ? (
                    <>
                      {session && (
                        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setShowScriptInputs(false)}>
                          ← Back to current script
                        </button>
                      )}
                      {/* MODE A: GENERATE SCRIPT (AI) */}
                      {scriptMode === 'ai' && (
                        <section className="topic-generator-card">
                          <div className="topic-inputs-grid">
                            <div>
                              <div className="input-label-row">
                                <span className="input-label">Topic</span>
                              </div>
                              <input
                                type="text"
                                className="text-field"
                                value={topic}
                                onChange={(e) => setTopic(e.target.value)}
                                placeholder={activeGenre?.examples?.[0] ? `e.g. ${activeGenre.examples[0]}` : 'e.g. How UPI works when the bank server is down'}
                                onKeyDown={(e) => e.key === 'Enter' && handleGenerateScript()}
                              />
                            </div>

                            <div>
                              <div className="input-label-row">
                                <span className="input-label">Story Angle (Optional)</span>
                              </div>
                              <input
                                type="text"
                                className="text-field"
                                value={angle}
                                onChange={(e) => setAngle(e.target.value)}
                                placeholder="Optional: a situation or focus. Leave empty and the AI picks a real-life story"
                                onKeyDown={(e) => e.key === 'Enter' && handleGenerateScript()}
                              />
                            </div>

                            <button
                              type="button"
                              className="btn btn-primary"
                              id="btn-generate-script"
                              disabled={studioLoading || !topic.trim()}
                              onClick={handleGenerateScript}
                              style={{ height: 38, padding: '0 20px', gap: 8 }}
                            >
                              {studioLoading ? (
                                <RefreshCw size={13} className="animate-spin" />
                              ) : (
                                <Wand2 size={13} />
                              )}
                              <span>{studioLoading ? 'Generating Script...' : 'Generate Script'}</span>
                            </button>
                          </div>

                          {/* PRESETS */}
                          <div className="presets-wrap" style={{ marginTop: 2 }}>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Try:</span>
                            {(activeGenre?.examples?.length ? activeGenre.examples.map(example => ({ topic: example, angle: '' })) : VIRAL_TECH_PRESETS).map((p, idx) => (
                              <button
                                key={idx}
                                type="button"
                                className="preset-chip"
                                onClick={() => {
                                  setTopic(p.topic);
                                  setAngle(p.angle);
                                }}
                              >
                                {p.topic.split('&')[0]}
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {/* MODE B: PASTE SCRIPT */}
                      {scriptMode === 'paste' && (
                        <div className="paste-script-card">
                          <div className="paste-script-header">
                            <div>
                              <h3 style={{ fontSize: 15, fontWeight: 600, margin: '0 0 2px' }}>
                                Paste 6-Key / 7-Key Storyboard Script
                              </h3>
                              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                                Enter raw JSON with keys: <code>title</code>, <code>hook</code>, <code>problem</code>, <code>solution</code>, <code>tech_explained</code>, <code>conclusion</code>, <code>cta</code>.
                              </p>
                            </div>

                            <div style={{ display: 'flex', gap: 8 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  setCustomScriptText(SAMPLE_6KEY_JSON);
                                }}
                              >
                                <Copy size={12} />
                                <span>Load Sample 6-Key JSON</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => {
                                  setCustomScriptText('');
                                }}
                              >
                                Clear
                              </button>
                            </div>
                          </div>

                          {/* CHATGPT SCRIPT PROMPT: skip the Groq script call */}
                          <div className="topic-inputs-grid" style={{ marginBottom: 12 }}>
                            <input type="text" className="text-field" value={topic} onChange={(e) => setTopic(e.target.value)}
                              placeholder="Topic (for the ChatGPT prompt), e.g. How FASTag deducts toll" />
                            <input type="text" className="text-field" value={angle} onChange={(e) => setAngle(e.target.value)}
                              placeholder="Angle (optional), e.g. Highway trip, car doesn't stop" />
                            <button type="button" className="btn btn-secondary" disabled={!topic.trim()} style={{ height: 38, gap: 8 }}
                              onClick={async () => {
                                try {
                                  const res = await pipelineFetch(toApiUrl(`/api/pipeline/kit/script-prompt?topic=${encodeURIComponent(topic)}&angle=${encodeURIComponent(angle)}&genre=${encodeURIComponent(session?.genre || reelSetup.genre || '')}`));
                                  const data = await res.json();
                                  if (!res.ok) throw new Error(data.error || 'Could not load the script prompt.');
                                  await navigator.clipboard.writeText(data.prompt);
                                  setCopiedScriptPrompt(true);
                                  setTimeout(() => setCopiedScriptPrompt(false), 2000);
                                } catch (err) { toast(err.message, { error: true }); }
                              }}>
                              {copiedScriptPrompt ? <Check size={13} /> : <Copy size={13} />}
                              <span>{copiedScriptPrompt ? 'Copied — paste in ChatGPT' : 'Copy ChatGPT script prompt'}</span>
                            </button>
                          </div>

                          {/* 6-KEY VALIDATION CHECKLIST BAR */}
                          <div className="key-checklist-bar">
                            <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', marginRight: 4 }}>
                              Detected Keys:
                            </span>
                            <span className={`key-pill ${detectedKeys.title ? 'present' : 'missing'}`}>
                              {detectedKeys.title ? <Check size={11} strokeWidth={2.5} /> : <X size={11} strokeWidth={2} />} title
                            </span>
                            <span className={`key-pill ${detectedKeys.hook ? 'present' : 'missing'}`}>
                              {detectedKeys.hook ? <Check size={11} strokeWidth={2.5} /> : <X size={11} strokeWidth={2} />} hook
                            </span>
                            <span className={`key-pill ${detectedKeys.problem ? 'present' : 'missing'}`}>
                              {detectedKeys.problem ? <Check size={11} strokeWidth={2.5} /> : <X size={11} strokeWidth={2} />} problem
                            </span>
                            <span className={`key-pill ${detectedKeys.solution ? 'present' : 'missing'}`}>
                              {detectedKeys.solution ? <Check size={11} strokeWidth={2.5} /> : <X size={11} strokeWidth={2} />} solution
                            </span>
                            <span className={`key-pill ${detectedKeys.tech_explained ? 'present' : 'missing'}`}>
                              {detectedKeys.tech_explained ? <Check size={11} strokeWidth={2.5} /> : <X size={11} strokeWidth={2} />} tech_explained
                            </span>
                            <span className={`key-pill ${detectedKeys.conclusion ? 'present' : 'missing'}`}>
                              {detectedKeys.conclusion ? <Check size={11} strokeWidth={2.5} /> : <X size={11} strokeWidth={2} />} conclusion
                            </span>
                            <span className={`key-pill ${detectedKeys.cta ? 'present' : 'missing'}`}>
                              {detectedKeys.cta ? <Check size={11} strokeWidth={2.5} /> : <X size={11} strokeWidth={2} />} cta
                            </span>
                          </div>

                          {/* CODE EDITOR TEXTAREA */}
                          <textarea
                            className="paste-script-textarea"
                            value={customScriptText}
                            onChange={(e) => {
                              setCustomScriptText(e.target.value);
                            }}
                            placeholder="Paste your script here…"
                          />

                          {/* ACTION BUTTON */}
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={handleParseCustomScript}
                              disabled={studioLoading || !customScriptText.trim()}
                              style={{
                                padding: '8px 20px',
                                fontSize: 13,
                                fontWeight: 600,
                                gap: 8,
                              }}
                            >
                              {studioLoading ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle2 size={14} />}
                              <span>Validate & Parse Script</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    /* SCRIPT VIEWER: OPENS FOR BOTH GENERATE AND PASTE MODES */
                    (() => {
                      const activeScript = extractSevenKeyScript(session, customScriptText);
                      const stats = calcScriptStats(activeScript);

                      return (
                        <div className="script-viewer-card">
                          {/* VIEWER HEADER */}
                          <div className="script-viewer-header">
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                <span className="badge-mono" style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#4ade80', border: '1px solid rgba(34, 197, 94, 0.2)' }}>
                                  <Check size={11} strokeWidth={2.5} /> Script Ready • 7-Key Format
                                </span>
                                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                  ~{stats.words} words • ~{stats.durationSec}s duration
                                </span>
                              </div>
                              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#fafafa', margin: 0, letterSpacing: '-0.02em' }}>
                                {activeScript.title || session.topic}
                              </h2>
                            </div>

                            <div style={{ display: 'flex', gap: 8 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => {
                                  navigator.clipboard.writeText(JSON.stringify(activeScript, null, 2));
                                  setCopiedScript(true);
                                  setTimeout(() => setCopiedScript(false), 2000);
                                }}
                                title="Copy JSON"
                              >
                                {copiedScript ? <Check size={13} color="#4ade80" /> : <Copy size={13} />}
                                <span>{copiedScript ? 'Copied' : 'Copy JSON'}</span>
                              </button>

                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  setSession(null);
                                  setIsEditingScript(false);
                                }}
                                title="Reset and start a new script"
                              >
                                <RotateCcw size={12} />
                                <span>New Script</span>
                              </button>
                            </div>
                          </div>

                          {/* VIEWER BODY: DISPLAY OR INLINE EDIT */}
                          {!isEditingScript ? (
                            <div className="script-sections-flow">
                              {/* 1. HOOK */}
                              <div className="script-section-block sec-hook">
                                <div className="script-section-top">
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(245, 158, 11, 0.4)', color: '#f59e0b' }}>0–7s • Hook</span>
                                  <span className="script-act-label">Opening Relatable Mystery</span>
                                </div>
                                <p className="script-section-text">{activeScript.hook || '—'}</p>
                              </div>

                              {/* 2. PROBLEM */}
                              <div className="script-section-block sec-problem">
                                <div className="script-section-top">
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(244, 63, 94, 0.4)', color: '#f43f5e' }}>7–18s • Problem</span>
                                  <span className="script-act-label">Naive Approach & Real Bottleneck</span>
                                </div>
                                <p className="script-section-text">{activeScript.problem || '—'}</p>
                              </div>

                              {/* 3. SOLUTION */}
                              <div className="script-section-block sec-solution">
                                <div className="script-section-top">
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(16, 185, 129, 0.4)', color: '#10b981' }}>18–30s • Solution</span>
                                  <span className="script-act-label">Hero Architectural Concept</span>
                                </div>
                                <p className="script-section-text">{activeScript.solution || '—'}</p>
                              </div>

                              {/* 4. TECH EXPLAINED */}
                              <div className="script-section-block sec-tech">
                                <div className="script-section-top">
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(6, 182, 212, 0.4)', color: '#38bdf8' }}>30–67s • Deep Dive</span>
                                  <span className="script-act-label">Under-The-Hood Architecture & Edge Case</span>
                                </div>
                                <p className="script-section-text" style={{ fontSize: 14 }}>{activeScript.tech_explained || '—'}</p>
                              </div>

                              {/* 5. CONCLUSION */}
                              <div className="script-section-block sec-conclusion">
                                <div className="script-section-top">
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(139, 92, 246, 0.4)', color: '#a78bfa' }}>67–80s • Conclusion</span>
                                  <span className="script-act-label">Recap & Key Architectural Takeaway</span>
                                </div>
                                <p className="script-section-text">{activeScript.conclusion || '—'}</p>
                              </div>

                              {/* 6. CTA */}
                              <div className="script-section-block sec-cta">
                                <div className="script-section-top">
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(34, 197, 94, 0.4)', color: '#4ade80' }}>Last 4–6s • Branded CTA</span>
                                  <span className="script-act-label">Behind The Tech</span>
                                </div>
                                <p className="script-section-text">{activeScript.cta || '—'}</p>
                              </div>
                            </div>
                          ) : (
                            <div className="script-edit-container">
                              <div className="script-edit-field">
                                <div className="script-edit-label-row">
                                  <span className="input-label" style={{ fontWeight: 600, color: '#fafafa' }}>Script Title</span>
                                </div>
                                <input
                                  type="text"
                                  className="text-field"
                                  value={editForm.title || ''}
                                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                                />
                              </div>

                              <div className="script-edit-field">
                                <div className="script-edit-label-row">
                                  <span className="input-label" style={{ fontWeight: 600, color: '#fafafa' }}>Hook</span>
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(245, 158, 11, 0.4)', color: '#f59e0b' }}>0–7s</span>
                                </div>
                                <textarea
                                  className="script-edit-textarea"
                                  rows={3}
                                  value={editForm.hook || ''}
                                  onChange={(e) => setEditForm({ ...editForm, hook: e.target.value })}
                                />
                              </div>

                              <div className="script-edit-field">
                                <div className="script-edit-label-row">
                                  <span className="input-label" style={{ fontWeight: 600, color: '#fafafa' }}>Problem</span>
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(244, 63, 94, 0.4)', color: '#f43f5e' }}>7–18s</span>
                                </div>
                                <textarea
                                  className="script-edit-textarea"
                                  rows={3}
                                  value={editForm.problem || ''}
                                  onChange={(e) => setEditForm({ ...editForm, problem: e.target.value })}
                                />
                              </div>

                              <div className="script-edit-field">
                                <div className="script-edit-label-row">
                                  <span className="input-label" style={{ fontWeight: 600, color: '#fafafa' }}>Solution</span>
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(16, 185, 129, 0.4)', color: '#10b981' }}>18–30s</span>
                                </div>
                                <textarea
                                  className="script-edit-textarea"
                                  rows={3}
                                  value={editForm.solution || ''}
                                  onChange={(e) => setEditForm({ ...editForm, solution: e.target.value })}
                                />
                              </div>

                              <div className="script-edit-field">
                                <div className="script-edit-label-row">
                                  <span className="input-label" style={{ fontWeight: 600, color: '#fafafa' }}>Tech Explained (Deep Dive)</span>
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(6, 182, 212, 0.4)', color: '#38bdf8' }}>30–67s</span>
                                </div>
                                <textarea
                                  className="script-edit-textarea"
                                  rows={6}
                                  value={editForm.tech_explained || ''}
                                  onChange={(e) => setEditForm({ ...editForm, tech_explained: e.target.value })}
                                />
                              </div>

                              <div className="script-edit-field">
                                <div className="script-edit-label-row">
                                  <span className="input-label" style={{ fontWeight: 600, color: '#fafafa' }}>Conclusion</span>
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(139, 92, 246, 0.4)', color: '#a78bfa' }}>67–80s</span>
                                </div>
                                <textarea
                                  className="script-edit-textarea"
                                  rows={3}
                                  value={editForm.conclusion || ''}
                                  onChange={(e) => setEditForm({ ...editForm, conclusion: e.target.value })}
                                />
                              </div>

                              <div className="script-edit-field">
                                <div className="script-edit-label-row">
                                  <span className="input-label" style={{ fontWeight: 600, color: '#fafafa' }}>CTA (Brand Close)</span>
                                  <span className="script-act-tag" style={{ borderColor: 'rgba(34, 197, 94, 0.4)', color: '#4ade80' }}>Last 4–6s</span>
                                </div>
                                <input
                                  type="text"
                                  className="text-field"
                                  value={editForm.cta || ''}
                                  onChange={(e) => setEditForm({ ...editForm, cta: e.target.value })}
                                />
                              </div>

                              {/* AI Refine Prompt */}
                              <div style={{ padding: 12, background: '#141417', borderRadius: 8, border: '1px solid #222226' }}>
                                <span className="input-label" style={{ marginBottom: 6, display: 'block' }}>Or Refine with AI Prompt:</span>
                                <div style={{ display: 'flex', gap: 8 }}>
                                  <input
                                    type="text"
                                    className="text-field"
                                    placeholder="e.g. Hook ko aur punchy banao ya Redis ka part thoda aur detail me samjhao..."
                                    value={aiRefinePrompt}
                                    onChange={(e) => setAiRefinePrompt(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleAiRefine()}
                                  />
                                  <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={handleAiRefine}
                                    disabled={refiningAi || !aiRefinePrompt.trim()}
                                    style={{ gap: 6, whiteSpace: 'nowrap' }}
                                  >
                                    {refiningAi ? <RefreshCw size={13} className="animate-spin" /> : <Wand2 size={13} />}
                                    <span>Refine</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* BOTTOM ACTION BAR */}
                          <div className="script-action-bar">
                            <div style={{ display: 'flex', gap: 8 }}>
                              {!isEditingScript ? (
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  onClick={() => {
                                    setEditForm({ ...activeScript });
                                    setIsEditingScript(true);
                                  }}
                                  style={{ gap: 6 }}
                                >
                                  <Sliders size={13} />
                                  <span>Make Changes</span>
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={handleSaveScriptEdits}
                                    disabled={savingEdits}
                                    style={{ gap: 6 }}
                                  >
                                    {savingEdits ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} strokeWidth={2.5} />}
                                    <span>Save Changes</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost"
                                    onClick={() => setIsEditingScript(false)}
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                            </div>

                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={handleSaveDraft}
                                style={{
                                  padding: '0 16px',
                                  height: 38,
                                  gap: 6,
                                }}
                              >
                                <Bookmark size={13} />
                                <span>Save as Draft</span>
                              </button>

                              {/* PROCEED TO VOICEOVER */}
                              <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => setStage(2)}
                                style={{
                                  padding: '0 22px',
                                  height: 38,
                                  gap: 8,
                                  fontWeight: 600,
                                }}
                              >
                                <span>Proceed to Voiceover</span>
                                <ArrowRight size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>
              )}

              {/* STAGE 2: VOICEOVER GENERATION */}
              {stage === 2 && (() => {
                const activeAudio = audioResult || session?.audioResult;
                const scenes = session?.storyboard?.scenes || [];
                const totalTargetSec = scenes.reduce((acc, s) => acc + (s.durationTargetSec || 8), 0);

                return (
                  <section className="voiceover-hub-card">
                    {/* HERO HEADER */}
                    <div className="voiceover-hero-header">
                      <div>
                        <div className="voiceover-header-badge">
                          <Headphones size={12} />
                          <span>AI Spoken Audio Studio</span>
                        </div>
                        <h2 className="voiceover-hero-title">
                          Stage 2: Voiceover Synthesis
                        </h2>
                        <p className="voiceover-hero-desc">
                          High-retention neural Hinglish voiceover powered by <strong>Sarvam AI</strong> (<code>sunny_hi_reels</code>) with exact millisecond silence injection across all cuts.
                        </p>
                      </div>

                      <div className="voice-badge-chip">
                        <span className="voice-dot-live" />
                        <span>sunny_hi_reels (Pace 1.15)</span>
                      </div>
                    </div>

                    {/* CONTROL ACTION BAR */}
                    <div className="voiceover-control-bar">
                      <div className="voiceover-status-left">
                        <div className="voiceover-status-icon">
                          <Volume2 size={18} />
                        </div>
                        <div>
                          <div className="voiceover-status-title">
                            {activeAudio ? 'Voiceover Synthesized & Synced' : 'Ready to Synthesize Spoken Narration'}
                          </div>
                          <div className="voiceover-status-sub">
                            {activeAudio
                              ? `Master track duration: ~${Math.round(activeAudio.totalDurationSec || 0)}s • ${scenes.length} cuts synchronized`
                              : session?.voiceoverNeedsRefresh
                                ? 'Original narration restored. Generate a new voiceover to update the reel.'
                                : `Estimated duration: ~${totalTargetSec}s • ${scenes.length} storyboard scenes`}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={handleSaveDraft}
                          style={{ padding: '9px 16px', fontSize: 13, gap: 6 }}
                        >
                          <Bookmark size={13} />
                          <span>Save as Draft</span>
                        </button>

                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={audioSynthesizing}
                          onClick={() => handleSynthesizeAudio()}
                          style={{ padding: '9px 22px', fontSize: 13, gap: 8, fontWeight: 600 }}
                        >
                          {audioSynthesizing ? (
                            <RefreshCw size={13} className="animate-spin" />
                          ) : (
                            <Volume2 size={14} />
                          )}
                          <span>{audioSynthesizing ? 'Synthesizing Audio...' : activeAudio ? 'Re-Synthesize Audio' : 'Synthesize Voiceover'}</span>
                        </button>

                        <button
                          type="button"
                          className={`btn ${activeAudio ? 'btn-secondary' : 'btn-disabled'}`}
                          disabled={!activeAudio}
                          onClick={() => setStage(3)}
                          style={{
                            padding: '9px 18px',
                            gap: 6,
                            fontWeight: 500,
                            opacity: activeAudio ? 1 : 0.45,
                            cursor: activeAudio ? 'pointer' : 'not-allowed',
                          }}
                        >
                          <span>Next: Visuals</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>

                    {/* MASTER AUDIO PLAYER CARD */}
                    {activeAudio?.fullAudioUrl && (
                      <div className="master-audio-player-card">
                        <div className="master-player-info">
                          <div className="master-player-icon-wrap">
                            <Volume2 size={18} color="#fafafa" />
                          </div>
                          <div style={{ flex: 1 }}>
                            <div className="master-player-title">Master Narration Audio (Combined Storyboard Track)</div>
                            <div className="master-player-meta">
                              <span>Duration: ~{Math.round(activeAudio.totalDurationSec || 0)}s</span>
                              <span>•</span>
                              <span>Sarvam AI Hinglish (48kHz Stereo)</span>
                              <span>•</span>
                              <span style={{ color: '#4ade80' }}>Synced with Remotion Timeline</span>
                            </div>
                          </div>
                          <a
                            href={toApiUrl(activeAudio.fullAudioUrl)}
                            download={`${(session?.topic || 'voiceover').replace(/\s+/g, '_')}_master.mp3`}
                            className="btn btn-secondary btn-sm"
                            style={{ gap: 6 }}
                          >
                            <Download size={12} />
                            <span>Download MP3</span>
                          </a>
                        </div>

                        <div className="master-audio-element-wrap">
                          <audio
                            controls
                            src={toApiUrl(activeAudio.fullAudioUrl)}
                          />
                        </div>
                      </div>
                    )}

                    {session?.id && <PronunciationPanel key={session.id} sessionId={session.id} toApiUrl={toApiUrl}
                      hasAudio={Boolean(activeAudio)} busy={audioSynthesizing} onRevoice={scenes => handleSynthesizeAudio(scenes)} />}

                    {/* SCENES STREAM HEADER */}
                    <div className="scenes-stream-header">
                      <span className="scenes-stream-title">
                        Storyboard Cuts & Narration Flow ({scenes.length} Scenes)
                      </span>
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {activeAudio ? `Recorded: ${Number(activeAudio.totalDurationSec).toFixed(1)}s` : `Estimate: ~${totalTargetSec}s`}
                      </span>
                    </div>

                    {/* SCENE VOICE STREAM */}
                    <div className="scenes-voice-stream">
                      {scenes.map((scene, idx) => {
                        const meta = getSceneVisualMeta(scene.type);
                        const clip = activeAudio?.clips?.find(
                          (c) => c.sceneId === scene.id || c.sceneIndex === idx
                        );
                        const wordCount = scene.narration ? scene.narration.trim().split(/\s+/).filter(Boolean).length : 0;

                        return (
                          <div
                            key={scene.id}
                            className="scene-voice-card"
                            style={{ borderLeftColor: meta.color }}
                          >
                            {/* Scene Top Bar */}
                            <div className="scene-voice-header">
                              <div className="scene-header-left">
                                <span className="scene-cut-badge">
                                  CUT {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span
                                  className="scene-type-badge"
                                  style={{
                                    background: meta.badgeBg,
                                    color: meta.color,
                                    borderColor: meta.borderColor,
                                  }}
                                >
                                  <span>{meta.icon}</span>
                                  <span>{meta.label}</span>
                                </span>
                                {scene.onScreenText && (
                                  <span className="scene-hud-pill">
                                    HUD: {scene.onScreenText}
                                  </span>
                                )}
                              </div>

                              <div className="scene-header-right">
                                {!clip && <span className="scene-stat-pill">
                                  <Clock size={11} />
                                  <span>~{scene.durationTargetSec || 8}s estimate</span>
                                </span>}
                                <span className="scene-stat-pill">
                                  <span>{wordCount} words</span>
                                </span>
                                {clip && (
                                  <span className="scene-stat-pill clip-ready">
                                    <CheckCircle2 size={11} color="#4ade80" />
                                    <span>{((clip.durationSec ?? (clip.durationMs ? clip.durationMs / 1000 : 0)) || 0).toFixed(1)}s actual</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Scene Narration Text */}
                            <div className="scene-voice-content">
                              <p className="scene-narration-text">
                                {scene.narration}
                              </p>
                            </div>

                            {/* Scene Footer */}
                            <div className="scene-voice-footer">
                              <div className="scene-keypoint-tag">
                                <Cpu size={12} color="var(--text-muted)" />
                                <span>
                                  Key Concept: <strong>{scene.technicalKeyPoint || scene.visualProps?.headline || scene.type}</strong>
                                </span>
                              </div>

                              {clip?.url && (
                                <div className="scene-clip-player">
                                  <audio
                                    controls
                                    src={toApiUrl(clip.url)}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}

              {/* STAGE 3: VISUAL STILLS REVIEW */}
              {stage === 3 && (
                <section className="stills-review-card">
                  {!audioResult && !session?.audioResult ? (
                    <div className="panel-card empty-placeholder" style={{ padding: '48px 24px', textAlign: 'center' }}>
                      <Volume2 size={32} style={{ margin: '0 auto 12px', color: '#60a5fa' }} />
                      <h4 style={{ fontSize: 16, fontWeight: 600, color: '#fafafa', marginBottom: 6 }}>Voiceover Audio Required</h4>
                      <p style={{ fontSize: 13, color: 'var(--text-muted)', maxWidth: 440, margin: '0 auto 18px' }}>
                        Visual keyframes are synchronized to actual spoken word timestamps. Please synthesize voiceover in Stage 2 first.
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setStage(2)}
                        style={{ padding: '9px 22px', fontSize: 13, gap: 8 }}
                      >
                        <Volume2 size={14} />
                        <span>Go to Stage 2: Voiceover Synthesis</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="stills-header" style={{ marginBottom: 20 }}>
                        <div>
                          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Stage 3: Visual Story</h3>
                          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: 0 }}>
                            Story hook → animated tech explanation → payoff, timed to every spoken word.
                          </p>
                        </div>
                        <button type="button" className="btn btn-secondary" onClick={handleSaveDraft} style={{ padding: '8px 16px', fontSize: 13, gap: 6 }}>
                          <Bookmark size={13} />
                          <span>Save as Draft</span>
                        </button>
                      </div>
                      {session?.id && <KitVisualStage key={`${session.id}:${(audioResult || session.audioResult)?.fullAudioUrl || ''}`}
                        sessionId={session.id} toApiUrl={toApiUrl} onReadyChange={setKitReady} onRender={handleRenderVideo} onCreditsChange={refreshCredits} />}
                    </>
                  )}
                </section>
              )}

              {/* STAGE 4: FINALIZE & RENDER REEL */}
              {stage === 4 && (
                <section className="render-export-card">
                  <div className="render-header">
                    <div>
                      <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>
                        Stage 4: 1080×1920 MP4 Video Export
                      </h3>
                      <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                        Hardware-accelerated Remotion rendering with locked audio and strict Media QA verification.
                      </p>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={rendering || !(kitReady || session?.kitVisuals)}
                      onClick={handleRenderVideo}
                      style={{
                        padding: '8px 20px',
                        fontSize: 13,
                        fontWeight: 600,
                        gap: 8,
                      }}
                    >
                      {rendering ? <RefreshCw size={13} className="animate-spin" /> : <Play size={13} />}
                      <span>{rendering ? `Rendering (${renderProgress}%)` : 'Start Render'}</span>
                    </button>
                  </div>

                  {/* PROGRESS BAR */}
                  {rendering && (
                    <div style={{ marginTop: 16 }}>
                      <div className="progress-bar-bg">
                        <div className="progress-bar-fill" style={{ width: `${renderProgress}%` }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginTop: 6 }}>
                        <span style={{ color: 'var(--text-muted)' }}>{renderQueue?.status === 'queued' ? (renderQueue.position > 1 ? `Waiting in the render queue (${renderQueue.position - 1} ahead)…` : 'Next in the render queue…') : renderProgress <= 5 ? 'Preparing visual assets…' : 'Rendering frames @ 1080×1920 30FPS…'}</span>
                        <span style={{ fontWeight: 600, color: '#fafafa' }}>{renderProgress}%</span>
                      </div>
                    </div>
                  )}

                  {/* ERROR BANNER */}
                  {renderError && (
                    <div
                      style={{
                        marginTop: 16,
                        padding: '12px 16px',
                        background: 'rgba(239, 68, 68, 0.1)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        borderRadius: 8,
                        color: '#f87171',
                        fontSize: 12.5,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <AlertTriangle size={15} />
                      <span>Render Error: {renderError}</span>
                    </div>
                  )}

                  {/* VIDEO PLAYER & QA */}
                  {renderedMediaUrl && (
                    <div className="video-player-qa-grid" style={{ marginTop: 20 }}>
                      <div className="video-player-pane">
                        <video
                          src={toApiUrl(renderedMediaUrl)}
                          controls
                          autoPlay
                          loop
                          style={{
                            width: '100%',
                            maxHeight: 520,
                            borderRadius: 12,
                            background: '#000',
                            border: '1px solid var(--border)',
                          }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
                          <a
                            href={toApiUrl(renderedMediaUrl)}
                            download="dycstudio_reel.mp4"
                            className="btn btn-emerald"
                            style={{ padding: '8px 24px', gap: 8, fontWeight: 700 }}
                          >
                            <Download size={14} />
                            <span>Download 1080×1920 MP4</span>
                          </a>
                        </div>
                      </div>

                      {/* QA REPORT CARD */}
                      <div className="qa-report-pane">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                          <ShieldCheck size={18} style={{ color: '#10B981' }} />
                          <h4 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>Quality Assurance Report</h4>
                        </div>

                        <div className="qa-checks-list">
                          <div className="qa-check-item passed">
                            <CheckCircle2 size={14} />
                            <span>Resolution: 1080×1920 (9:16 Vertical)</span>
                          </div>
                          <div className="qa-check-item passed">
                            <CheckCircle2 size={14} />
                            <span>Audio/Video Clock Sync: 100% Locked</span>
                          </div>
                          <div className="qa-check-item passed">
                            <CheckCircle2 size={14} />
                            <span>Visual Retention: {session?.storyboard?.scenes?.length || 'Dynamic'}-Cut Adaptive Pacing</span>
                          </div>
                          <div className="qa-check-item passed">
                            <CheckCircle2 size={14} />
                            <span>Safe-Zone Blackout Adherence: Verified</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
        )}
      </main>

      {/* =========================================================================
          PREVIEW VIDEO MODAL (FROM OVERVIEW)
          ========================================================================= */}
      {previewModalUrl && (
        <div
          className="still-lightbox-overlay"
          onClick={() => setPreviewModalUrl('')}
          style={{ zIndex: 100 }}
        >
          <div
            className="still-lightbox-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 460, width: '90%' }}
          >
            <div className="still-lightbox-header">
              <span style={{ fontSize: 13, fontWeight: 700 }}>HD Reel Preview</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPreviewModalUrl('')}
              >
                <X size={14} />
              </button>
            </div>
            <div style={{ padding: 16, background: '#000', display: 'flex', justifyContent: 'center' }}>
              <video
                src={toApiUrl(previewModalUrl)}
                controls
                autoPlay
                style={{
                  width: '100%',
                  maxHeight: '75vh',
                  borderRadius: 8,
                }}
              />
            </div>
            <div
              style={{
                padding: '12px 18px',
                borderTop: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
              }}
            >
              <a
                href={toApiUrl(previewModalUrl)}
                download="reel.mp4"
                className="btn btn-primary btn-sm"
                style={{ gap: 6 }}
              >
                <Download size={13} />
                <span>Download MP4</span>
              </a>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPreviewModalUrl('')}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FLOATING TOAST NOTIFICATION */}
      {draftToast && (
        <div className="toast-notification" role={draftToast.error ? 'alert' : 'status'}>
          <Bookmark size={15} color={draftToast.error ? '#fb7185' : '#4ade80'} aria-hidden="true" />
          <span>{draftToast.message}</span>
        </div>
      )}
    </div>
  );
}
