// Scene kit: the reel composition. Plays a resolved reel spec over the saved narration.
import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import type { ResolvedReel, ResolvedShot } from '../../kit/resolve.js';
import { KineticCaptions } from '../KineticCaptions.js';
import { EditorialFonts, PremiumGridBackground } from '../PremiumVisuals.js';
import { C, T, alpha, applyTheme, clamp, display, glow, line, mono, radius, sans, stroke } from './primitives.js';
import { CardsScene, CtaScene, FlowScene, PhoneScene, RecordScene, StoryScene, WindowScene, registerLogos, toneColor } from './scenes.js';
import type { KitLogo } from '../../kit/logo-key.js';
import { ChartScene, CompareScene, DiagramScene, StatScene, TimelineScene } from './scenes-data.js';

export type KitNarration = { src: string; text: string; wordFrames: number[]; start: number; duration: number };
export type KitReelProps = { reel: ResolvedReel; images: Record<string, string>; narration: KitNarration[]; logos?: Record<string, KitLogo>; theme?: string };

/** The page behind the tech scenes: a glowing grid (Dark), a dot grid (Light), comic halftone (Cartoon) or a whiteboard. */
function ThemeBackground() {
  if (T.background === 'grid') return <PremiumGridBackground />;
  const base: React.CSSProperties = { pointerEvents: 'none', backgroundColor: C.canvas };
  if (T.background === 'dots') return <AbsoluteFill aria-hidden style={{ ...base,
    backgroundImage: `radial-gradient(${line(0.12)} 2px, transparent 2.5px), radial-gradient(ellipse at 20% 15%, ${alpha(C.cyan, 0.1)}, transparent 45%), radial-gradient(ellipse at 85% 70%, ${alpha(C.purple, 0.08)}, transparent 45%)`,
    backgroundSize: '44px 44px, auto, auto' }} />;
  if (T.background === 'halftone') return <AbsoluteFill aria-hidden style={{ ...base,
    backgroundImage: `radial-gradient(${alpha(C.amber, 0.28)} 3px, transparent 3.5px), radial-gradient(circle at 15% 10%, ${alpha(C.cyan, 0.22)}, transparent 35%), radial-gradient(circle at 90% 85%, ${alpha(C.red, 0.16)}, transparent 40%)`,
    backgroundSize: '36px 36px, auto, auto' }} />;
  return <AbsoluteFill aria-hidden style={{ ...base,
    backgroundImage: `linear-gradient(${line(0.05)} 2px, transparent 2px), linear-gradient(90deg, ${line(0.05)} 2px, transparent 2px), radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(0,0,0,0.06))`,
    backgroundSize: '96px 96px, 96px 96px, auto', boxShadow: 'inset 0 0 0 18px #D9DCE1, inset 0 0 0 22px #B8BDC4' }} />;
}

const IRIS = 22;

function Shot({ shot, images, brand }: { shot: ResolvedShot; images: Record<string, string>; brand: string }) {
  const scene = shot.scene as any;
  switch (scene.kind) {
    case 'story': return <StoryScene scene={scene} images={images} duration={shot.duration} />;
    case 'phone': return <PhoneScene scene={scene} />;
    case 'cards': return <CardsScene scene={scene} />;
    case 'flow': return <FlowScene scene={scene} />;
    case 'record': return <RecordScene scene={scene} />;
    case 'window': return <WindowScene scene={scene} />;
    case 'cta': return <CtaScene scene={scene} brand={brand} />;
    case 'chart': return <ChartScene scene={scene} />;
    case 'compare': return <CompareScene scene={scene} />;
    case 'stat': return <StatScene scene={scene} />;
    case 'timeline': return <TimelineScene scene={scene} />;
    case 'diagram': return <DiagramScene scene={scene} />;
    default: return null;
  }
}

/** Story → tech: the illustration opens into the grid from its focus point. Tech → story: the illustration opens out of it. */
function Transition({ shot, next, prev, children }: { shot: ResolvedShot; next?: ResolvedShot; prev?: ResolvedShot; children: React.ReactNode }) {
  const f = useCurrentFrame();
  const story = shot.scene.kind === 'story';
  const focus = story ? (shot.scene as any).focus as { x: number; y: number } : undefined;
  // With a bridge, the object has already grown to fill the frame: the story simply gives way to the explanation.
  if (story && (shot.scene as any).bridge && next && next.scene.kind !== 'cta') {
    return <AbsoluteFill style={{ opacity: interpolate(f, [shot.duration, shot.duration + 8], [1, 0], clamp) }}>{children}</AbsoluteFill>;
  }
  if (story && focus && next && next.scene.kind !== 'story' && next.scene.kind !== 'cta') {
    const start = shot.duration - IRIS;
    const r = interpolate(f, [start, shot.duration + 8], [0, 2300], { ...clamp, easing: t => t * t });
    const mask = `radial-gradient(circle at ${focus.x * 100}% ${focus.y * 100}%, transparent ${r}px, black ${r + 2}px)`;
    return (
      <>
        <AbsoluteFill style={{ WebkitMaskImage: mask, maskImage: mask }}>{children}</AbsoluteFill>
        {f >= start && <div style={{ position: 'absolute', left: focus.x * 1080 - r, top: focus.y * 1920 - r, width: r * 2, height: r * 2,
          borderRadius: '50%', border: `${stroke(6)}px solid ${C.cyan}`, boxShadow: glow(C.cyan, 40), opacity: Math.max(0, 1 - (f - start) / 30) }} />}
      </>
    );
  }
  if (story && focus && prev && prev.scene.kind !== 'story') {
    const r = interpolate(f, [0, 18], [0, 1500], clamp);
    const mask = `radial-gradient(circle at ${focus.x * 100}% ${focus.y * 100}%, black ${r}px, transparent ${r + 2}px)`;
    return <AbsoluteFill style={{ WebkitMaskImage: mask, maskImage: mask }}>{children}</AbsoluteFill>;
  }
  return <AbsoluteFill style={{ opacity: interpolate(f, [0, 8], [0, 1], clamp) }}>{children}</AbsoluteFill>;
}

function Header({ header }: { header: ResolvedReel['header'] }) {
  return (
    <div style={{ position: 'absolute', top: 196, left: 60, right: 140, display: 'flex', justifyContent: 'space-between',
      fontFamily: mono, fontSize: 24, letterSpacing: 3, color: alpha(C.ink, 0.72) }}>
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: 24 }}>
        {header.series.toUpperCase()} · <span style={{ color: C.cyan }}>{header.topic.toUpperCase()}</span>
      </span>
      <span style={{ flexShrink: 0 }}>{header.brand.toUpperCase()}</span>
    </div>
  );
}

function Chapters({ chapters, hiddenRanges }: { chapters: NonNullable<ResolvedReel['chapters']>; hiddenRanges: Array<[number, number]> }) {
  const f = useCurrentFrame();
  const mark = chapters.marks.filter(m => f >= m.at).at(-1);
  if (!mark || (chapters.until !== undefined && f >= chapters.until) || hiddenRanges.some(([a, b]) => f >= a && f < b)) return null;
  const colors = ['cyan', 'purple', 'green', 'amber'] as const;
  return (
    <div style={{ position: 'absolute', top: 254, left: 60, right: 140, display: 'flex', gap: 12 }}>
      {chapters.labels.map((label, i) => (
        <div key={label} style={{ flex: 1, padding: '8px 12px', borderRadius: radius(14), textAlign: 'center', fontFamily: sans, fontWeight: 800, fontSize: 22,
          whiteSpace: 'nowrap', color: mark.index === i ? C.onAccent : C.secondary, background: mark.index === i ? toneColor(colors[i]) : line(0.06) }}>
          0{i + 1} {label}
        </div>
      ))}
    </div>
  );
}

function Progress({ total }: { total: number }) {
  const f = useCurrentFrame();
  return <div style={{ position: 'absolute', top: 0, left: 0, height: 6, width: `${(f / total) * 100}%`, background: C.cyan, opacity: 0.8 }} />;
}

/** Sound design derived from the spec: whoosh on cuts, ding on packet arrivals, buzzer on errors, pop on story beats. */
function soundCues(reel: ResolvedReel) {
  const cues: Array<[string, number, number]> = [];
  reel.shots.forEach((shot, i) => {
    if (i) cues.push(['sfx/whoosh.wav', shot.from, 0.14]);
    const scene = shot.scene as any;
    if (scene.kind === 'flow') {
      for (const e of scene.events) {
        if (e.type === 'packet' && !e.fail) cues.push(['sfx/ding.wav', shot.from + (e.until ?? e.at + 36), 0.12]);
        if ((e.type === 'state' && e.state === 'error') || (e.type === 'packet' && e.fail)) cues.push(['sfx/buzzer.wav', shot.from + e.at, 0.1]);
      }
    }
    if (scene.kind === 'phone' && scene.side?.alert) cues.push(['sfx/buzzer.wav', shot.from + scene.side.alert.at, 0.1]);
    if (['chart', 'compare', 'stat', 'timeline', 'diagram'].includes(scene.kind)) {
      const ats = [scene.at, scene.left?.at, scene.right?.at, ...(scene.items ?? []).map((item: any) => item.at), ...(scene.parts ?? []).map((part: any) => part.at),
        ...(scene.marks ?? []).map((mark: any) => mark.at), ...(scene.context ?? []).map((item: any) => item.at), scene.note?.at, scene.verdict?.at];
      for (const at of ats) if (typeof at === 'number') cues.push(['sfx/pop.wav', shot.from + at, 0.16]);
    }
    if (scene.kind === 'story') {
      for (const at of [scene.title?.at, scene.people?.at, scene.question?.at]) if (at !== undefined) cues.push(['sfx/pop.wav', shot.from + at, 0.2]);
      scene.notifications?.items.forEach((_: unknown, k: number) => cues.push(['sfx/ding.wav', shot.from + scene.notifications.at + k * (scene.notifications.every ?? 7), 0.1]));
      if (scene.shake !== undefined) cues.push(['sfx/buzzer.wav', shot.from + scene.shake, 0.12]);
    }
  });
  // keep the mix clean: at most one effect per 6 frames
  return cues.sort((a, b) => a[1] - b[1]).filter((cue, i, all) => i === 0 || cue[1] - all[i - 1][1] >= 6);
}

export function KitReel({ reel, images, narration, logos, theme }: KitReelProps) {
  applyTheme(theme);
  registerLogos(logos);
  const ctaFrom = reel.shots.find(s => s.scene.kind === 'cta')?.from ?? reel.total;
  const storyRanges = reel.shots.filter(s => s.scene.kind === 'story').map(s => [s.from, s.from + s.duration] as [number, number]);
  return (
    <AbsoluteFill style={{ background: C.canvas }}>
      <EditorialFonts />
      <ThemeBackground />
      {/* story shots render last so their iris transition sits above the neighbouring tech shot */}
      {reel.shots.map((shot, i) => ({ shot, i })).sort((a, b) => Number(a.shot.scene.kind === 'story') - Number(b.shot.scene.kind === 'story'))
        .map(({ shot, i }) => (
          <Sequence key={i} from={shot.from} durationInFrames={shot.duration + (shot.scene.kind === 'story' && reel.shots[i + 1] && reel.shots[i + 1].scene.kind !== 'cta' ? 10 : 0)}>
            <Transition shot={shot} next={reel.shots[i + 1]} prev={reel.shots[i - 1]}>
              <Shot shot={shot} images={images} brand={reel.header.brand} />
            </Transition>
          </Sequence>
        ))}
      <Sequence from={0} durationInFrames={ctaFrom}><Header header={reel.header} /></Sequence>
      {reel.chapters && <Chapters chapters={reel.chapters} hiddenRanges={storyRanges} />}
      {narration.map(n => (
        <Sequence key={n.start} from={n.start} durationInFrames={n.duration}>
          <Audio src={staticFile(n.src)} />
          <KineticCaptions narration={n.text} wordFrames={n.wordFrames} durationInFrames={n.duration} useBackdrop
            highlightColor={T.captions.highlight} ink={T.captions.ink} backdrop={T.captions.backdrop} fontFamily={display} fontWeight={T.sketch ? 700 : 750}
            fontSize={62} top={1520} chunkSize={3} />
        </Sequence>
      ))}
      <Audio src={staticFile('music/tech-ambient.wav')} volume={0.05} loop />
      {soundCues(reel).map(([src, at, volume], i) => (
        <Sequence key={`sfx${i}`} from={Math.max(0, at)} durationInFrames={45}><Audio src={staticFile(src)} volume={volume} /></Sequence>
      ))}
      <Progress total={reel.total} />
    </AbsoluteFill>
  );
}
