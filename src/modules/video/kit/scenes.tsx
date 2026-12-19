// Scene kit: data-driven scene components. Each takes a resolved scene (cue strings already turned into local frames).
import React from 'react';
import { logoKey, type KitLogo } from '../../kit/logo-key.js';
import { lucideIcon } from '../../kit/icons.js';
import { vectorTextAdvance } from '../../render/vector-text-metrics.js';
import { StoryFx, type StoryEffect } from './story-fx.js';
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame } from 'remotion';
import { IPhoneMockup, type PhoneLook } from '../PremiumVisuals.js';

/** In the light looks the phone is a silver handset with a screen in the look's own paper colour, so app names stay readable. */
const phoneLook = (): PhoneLook | undefined => T.id === 'dark' ? undefined
  : { screen: C.canvas, ink: C.ink, body: 'linear-gradient(118deg,#c9cdd3 0%,#f4f5f7 6%,#e3e6ea 40%,#d2d6dc 80%,#eef0f2 100%)', edge: C.border };
import {
  Avatar, BelowTitle, C, Chip, fitOffset, Cylinder, Gauge, Icon, Node, Packet, Route, SceneTitle, T, WhatsAppMark, alpha, clamp, contentShift, display, ease,
  dropGlow, glass, glow, line, mono, panel, radius, sans, shade, stroke, type Pt, type State, usePop,
} from './primitives.js';

type Tone = 'cyan' | 'purple' | 'green' | 'amber' | 'red' | 'white';
export const toneColor = (tone: Tone | undefined, fallback = C.cyan) =>
  tone ? { cyan: C.cyan, purple: C.purple, green: C.green, amber: C.amber, red: C.red, white: C.ink }[tone] : fallback;
const hueOf = (name: string) => [...name].reduce((sum, ch) => sum + ch.charCodeAt(0) * 37, 0) % 360;

export function IconByName({ name, size = 48, color }: { name?: string; size?: number; color?: string }) {
  switch (name) {
    case 'server': return <Icon.server size={size} color={color} />;
    case 'db': return <Icon.db size={size} color={color} />;
    case 'phone': return <Icon.phone size={size} color={color} />;
    case 'lock': return <Icon.lock size={size} color={color} />;
    case 'clock': return <Icon.clock size={size} color={color} />;
    case 'cpu': return <Icon.cpu size={size} color={color} />;
    case 'check': return <Icon.check size={size} color={color} />;
    case 'cross': return <Icon.cross size={size} color={color} />;
    case 'wifi': return <Icon.wifi size={size} color={color} />;
    case 'wifi-off': return <Icon.wifi size={size} color={color} off />;
    case 'gear': return <Icon.gear size={size} color={color} />;
    default: {
      // Any other name is a Lucide icon ("piggy-bank", "trending-up", "atom"); unknown names fall back to a neutral dot.
      const Lucide = lucideIcon(name);
      const Neutral = lucideIcon('circle-dot');
      return Lucide ? <Lucide size={size} color={color ?? C.ink} strokeWidth={T.stroke >= 3 ? 2.6 : 2.2} absoluteStrokeWidth={false} />
        : Neutral ? <Neutral size={size} color={color ?? C.ink} strokeWidth={T.stroke >= 3 ? 2.6 : 2.2} absoluteStrokeWidth={false} />
        : <Icon.server size={size} color={color} />;
    }
  }
}

/**
 * Real brand logos, resolved on the server (uploaded logos, then Simple Icons) and handed to the reel as props.
 * KitReel registers them before rendering its children; every render receives the same props, so this stays deterministic.
 */
let registeredLogos: Record<string, KitLogo> = {};
export function registerLogos(logos: Record<string, KitLogo> | undefined) { registeredLogos = logos ?? {}; }

export function Logo({ name, size = 56 }: { name?: string; size?: number }) {
  if (!name) return null;
  const logo = registeredLogos[logoKey(name)];
  if (logo?.type === 'glyph') {
    const [r, g, b] = [0, 2, 4].map(i => parseInt(logo.hex.slice(i, i + 2), 16));
    const ink = 0.299 * r + 0.587 * g + 0.114 * b > 186 ? '#111827' : '#ffffff';
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" style={{ flexShrink: 0, borderRadius: size * 0.22, boxShadow: `0 6px 16px ${shade(0.35)}` }}>
        <title>{logo.title}</title>
        <rect width="100" height="100" rx="22" fill={`#${logo.hex}`} />
        <g transform="translate(22 22) scale(2.333)"><path d={logo.path} fill={ink} /></g>
      </svg>
    );
  }
  if (logo?.type === 'image') {
    return (
      <div style={{ width: size, height: size, flexShrink: 0, borderRadius: size * 0.22, background: '#ffffff', display: 'grid', placeItems: 'center',
        overflow: 'hidden', boxShadow: `0 6px 16px ${shade(0.35)}` }}>
        <Img src={staticFile(logo.src)} style={{ width: '82%', height: '82%', objectFit: 'contain' }} />
      </div>
    );
  }
  if (logoKey(name) === 'whatsapp') return <WhatsAppMark size={size} />;
  return null;
}

/** Opacity for an element shown from `at` until `until` (both local frames). */
function useShown(at = 0, until?: number) {
  const frame = useCurrentFrame();
  const enter = usePop(at, 12);
  const exit = until === undefined ? 1 : interpolate(frame, [until - 8, until], [1, 0], clamp);
  return frame < at ? 0 : enter * exit;
}
const latest = <T extends { at: number }>(items: T[] | undefined, frame: number) =>
  items?.filter(item => frame >= item.at).at(-1);

// ================================================================= STORY
export type StoryProps = {
  image: string; focus: { x: number; y: number }; grade?: 'night' | 'day' | 'warm'; zoomAt?: number; shake?: number;
  title?: { text: string; accent?: string; at: number; until?: number };
  focusChip?: Array<{ text: string; tone: Tone; at: number }>;
  people?: { names: string[]; label?: string; at: number; until?: number };
  counter?: { to: number; label: string; at: number };
  notifications?: { app: string; logo?: string; at: number; every?: number; until?: number;
    items: Array<{ who: string; text: string; time: string; logo?: string }>; remaining?: { from: number; to: number; label: string } };
  question?: { text: string; accent?: string; at: number; until?: number };
  card?: { who: string; text: string; time: string; altTime?: string; at: number; highlightAt?: number };
  takeaways?: { title: { kicker?: string; text: string; tone?: Tone; at?: number };
    items: Array<{ text: string; icon?: string; tone: Tone; at: number }>; note?: { text: string; at: number } };
  poses?: Array<{ image: string; at: number; focus?: { x: number; y: number }; frame?: ShotFrame; move?: CameraMove; fx?: StoryEffect[] }>;
  frame?: ShotFrame;
  move?: CameraMove;
  fx?: StoryEffect[];
};
type CameraMove = 'push' | 'pull' | 'pan-left' | 'pan-right' | 'still';
type ShotFrame = 'wide' | 'medium' | 'close';
type Pose = { image: string; at: number; focus: { x: number; y: number }; frame?: ShotFrame; move?: CameraMove; fx?: StoryEffect[] };

/**
 * A medium or close shot is the same drawing with the camera moved in on the focus point. Kept gentle (1.6× at most) so
 * the drawing stays sharp, and the camera aims between the focus point and the centre so a guessed focus cannot frame an empty corner.
 */
const frameScale: Record<ShotFrame, number> = { wide: 1, medium: 1.3, close: 1.6 };
const aimFor = (focus: { x: number; y: number }, frame: ShotFrame = 'wide') => frame === 'wide' ? focus
  : { x: 0.5 + (focus.x - 0.5) * 0.5, y: 0.5 + (focus.y - 0.5) * 0.5 };

/** Camera transform for one pose: scale and horizontal shift over the time it is on screen. */
function camera(move: CameraMove, p: number) {
  switch (move) {
    case 'pull': return { scale: interpolate(p, [0, 1], [1.13, 1.02]), x: 0 };
    case 'pan-left': return { scale: 1.12, x: interpolate(p, [0, 1], [3.5, -3.5]) };
    case 'pan-right': return { scale: 1.12, x: interpolate(p, [0, 1], [-3.5, 3.5]) };
    case 'still': return { scale: 1.04, x: 0 };
    default: return { scale: interpolate(p, [0, 1], [1.0, 1.1]), x: 0 };
  }
}

/** One pose layer: its camera move, a soft "breathing" drift so the drawing never sits dead still, and a small punch-in on the cut. */
function PoseLayer({ pose, src, end, f, zoom, filter, opacity }: { pose: Pose; src: string; end: number; f: number; zoom: number; filter: string; opacity: number }) {
  const p = interpolate(f, [pose.at, Math.max(pose.at + 1, end)], [0, 1], clamp);
  const cam = camera(pose.move ?? 'push', p);
  const punch = pose.at > 0 ? interpolate(f - pose.at, [0, 8], [0.035, 0], { ...clamp, easing: Easing.out(Easing.cubic) }) : 0;
  const breathe = 1 + 0.005 * Math.sin(f / 19);
  const driftX = Math.sin(f / 47) * 5;
  const driftY = Math.cos(f / 61) * 4;
  const framing = frameScale[pose.frame ?? 'wide'];
  const aim = aimFor(pose.focus, pose.frame);
  return <Img src={staticFile(src)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity,
    transform: `translate(${cam.x}%, 0) translate(${driftX}px, ${driftY}px) scale(${(cam.scale * framing + punch) * breathe + zoom * 0.55})`,
    transformOrigin: `${aim.x * 100}% ${aim.y * 100}%`, filter }} />;
}

// Text on a story image must read against the photo, so its fade follows the theme's story text, not the page colour.
const veil = (a: number) => `rgba(${T.storyText.ink === '#FFFFFF' || T.storyText.ink === '#F8FAFC' ? '5,7,11' : '255,255,255'},${a})`;

export function StoryScene({ scene, images, duration }: { scene: StoryProps; images: Record<string, string>; duration: number }) {
  const f = useCurrentFrame();
  // Motion comic: the first image plus later poses, each cut in on its word.
  const poses: Pose[] = [{ image: scene.image, at: 0, focus: scene.focus, frame: scene.frame, move: scene.move ?? (scene.takeaways ? 'pull' : 'push'), fx: scene.fx },
    ...(scene.poses ?? []).map(pose => ({ ...pose, focus: pose.focus ?? scene.focus, fx: pose.fx ?? scene.fx }))].sort((a, b) => a.at - b.at);
  const current = poses.reduce((index, pose, i) => (f >= pose.at ? i : index), 0);
  const pose = poses[current];
  const previous = current > 0 ? poses[current - 1] : undefined;
  // Clean cut between framings of the same picture; short cross-fade only when the picture itself changes.
  const sameImageCut = Boolean(previous && previous.image === pose.image);
  const fade = sameImageCut ? 1 : interpolate(f - pose.at, [0, 6], [0, 1], clamp);
  // Cartoon titles get a comic outline; the others a soft shadow in the contrasting colour.
  const storyShadow = T.glow === 'hard'
    ? `3px 3px 0 ${T.storyText.shadow}, -2px -2px 0 ${T.storyText.shadow}, 2px -2px 0 ${T.storyText.shadow}, -2px 2px 0 ${T.storyText.shadow}`
    : `0 6px 24px ${T.storyText.shadow}`;
  const { focus } = pose;
  const fx = focus.x * 100;
  const fy = focus.y * 100;
  const zoom = scene.zoomAt === undefined ? 0 : interpolate(f, [scene.zoomAt, scene.zoomAt + 22], [0, 1], ease);
  const chips = scene.focusChip ?? [];
  const chip = latest(chips, f);
  const chipChange = chip ? f - chip.at : 99;
  const flash = interpolate(chipChange, [0, 4, 18], [0, 0.4, 0], clamp);
  const shake = scene.shake !== undefined && f >= scene.shake && f < scene.shake + 14 ? Math.sin(f * 2.7) * (scene.shake + 14 - f) * 0.9 : 0;
  const lit = chips.findIndex(c => c.tone === 'green');
  const brightness = scene.grade === 'night' ? (lit >= 0 && f >= chips[lit].at ? 0.98 : 0.8) : 1;
  const filter = scene.grade === 'warm' ? 'sepia(0.35) saturate(1.25) hue-rotate(-12deg) brightness(1.08) contrast(1.05)'
    : `brightness(${brightness}) saturate(${scene.grade === 'night' ? 0.9 : 1})`;
  // Hide title before notifications or card appears in the same upper band.
  const topOverlayStarts = [scene.notifications?.at, scene.card?.at].filter((x): x is number => x !== undefined);
  const crowdEnd = topOverlayStarts.length ? Math.min(...topOverlayStarts) : undefined;
  const titleShown = useShown(scene.title?.at ?? 9e9, scene.title?.until ?? crowdEnd);
  const peopleShown = useShown(scene.people?.at ?? 9e9, scene.people?.until ?? crowdEnd);
  const counterShown = usePop(scene.counter?.at ?? 9e9);
  const questionShown = useShown(scene.question?.at ?? 9e9, scene.question?.until ?? (scene.zoomAt ? scene.zoomAt + 8 : undefined));
  const chipShown = useShown(chips[0]?.at ?? 9e9, scene.zoomAt ? scene.zoomAt + 8 : undefined);
  const crowdShown = useShown(scene.notifications?.at ?? 9e9, scene.notifications?.until ?? (scene.zoomAt ? scene.zoomAt + 10 : undefined));
  const cardShown = usePop(scene.card?.at ?? 9e9, 14);
  const cardRing = usePop(scene.card?.highlightAt ?? 9e9, 10);
  const ring = chip?.tone === 'green' ? (chipChange % 24) / 24 : 0;
  const chipColor = toneColor(chip?.tone);
  const n = scene.notifications;
  const every = n?.every ?? 7;
  const arrived = n ? n.items.filter((_, i) => f >= n.at + i * every).length : 0;
  const warn = scene.shake !== undefined && f >= scene.shake;
  const remaining = n?.remaining ? Math.round(interpolate(f, [n.at, scene.shake ?? n.at + n.items.length * every], [n.remaining.from, n.remaining.to], clamp)) : 0;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `translateX(${shake}px)` }}>
        {previous && fade < 1 && <PoseLayer pose={previous} src={images[previous.image]} end={pose.at} f={f} zoom={zoom} filter={filter} opacity={1} />}
        <PoseLayer pose={pose} src={images[pose.image]} end={poses[current + 1]?.at ?? duration} f={f} zoom={zoom} filter={filter} opacity={previous ? fade : 1} />
      </AbsoluteFill>
      {pose.fx && <StoryFx effects={pose.fx} focus={focus} />}
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${fx}% ${fy}%, ${alpha(C.cyan, flash)} 0%, transparent 45%)` }} />
      <AbsoluteFill style={{ background: scene.takeaways
        ? `linear-gradient(180deg, ${veil(0.85)} 0%, ${veil(0.55)} 40%, ${veil(0.25)} 60%, ${veil(0.9)} 80%)`
        : `linear-gradient(180deg, ${veil(0.78)} 0%, ${veil(0)} 22%, ${veil(0)} 70%, ${veil(0.55)} 86%, ${veil(0.75)} 100%)` }} />
      {scene.grade === 'warm' && <AbsoluteFill style={{ background: 'radial-gradient(circle at 80% 10%, rgba(255,180,90,0.28), transparent 50%)' }} />}

      {scene.title && <div style={{ position: 'absolute', top: 262, left: 60, right: 140, opacity: titleShown,
        transform: `translateY(${(1 - Math.min(1, titleShown)) * 30}px)`, fontFamily: display, fontWeight: T.displayWeight, fontSize: 82, lineHeight: 1,
        color: T.storyText.ink, textShadow: storyShadow, letterSpacing: T.sketch ? 0 : -1 }}>
        {scene.title.text}{scene.title.accent && <> · <span style={{ color: C.red }}>{scene.title.accent}</span></>}
      </div>}

      {scene.people && <div style={{ position: 'absolute', top: 380, left: 60, width: 760, opacity: peopleShown }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 64px)', gap: 12 }}>
          {scene.people.names.map((name, i) => {
            const s = spring({ frame: f - scene.people!.at - i * 1.2, fps: 30, durationInFrames: 10, config: { damping: 12 } });
            return <div key={name + i} style={{ transform: `scale(${s})`, opacity: s, borderRadius: radius(32), border: `${stroke(3)}px solid ${glass(0.85)}` }}>
              <Avatar name={name} hue={hueOf(name)} size={64} /></div>;
          })}
        </div>
        <div style={{ marginTop: 18, fontFamily: sans, fontWeight: 800, fontSize: 40, color: T.storyText.ink, textShadow: storyShadow }}>
          {scene.people.label}
          {scene.counter && <span style={{ marginLeft: 22, opacity: counterShown, padding: '8px 22px', borderRadius: radius(40), background: C.whatsapp,
            color: '#05210f', fontSize: 38, fontWeight: 900, display: 'inline-block', transform: `scale(${0.8 + counterShown * 0.2})` }}>
            {Math.round(interpolate(f, [scene.counter.at, scene.counter.at + 30], [0, scene.counter.to], ease)).toLocaleString('en-IN')} {scene.counter.label}
          </span>}
        </div>
      </div>}

      {chip && <div style={{ position: 'absolute', left: focus.x * 1080, top: focus.y * 1920 - 150, transform: 'translateX(-50%)', opacity: chipShown }}>
        {ring > 0 && <div style={{ position: 'absolute', left: '50%', top: '50%', width: 120, height: 120, borderRadius: radius(60),
          transform: `translate(-50%,-50%) scale(${1 + ring * 1.6})`, border: `${stroke(3)}px solid ${chipColor}`, opacity: 1 - ring }} />}
        <div style={{ position: 'relative', padding: '10px 22px', borderRadius: radius(30), background: glass(0.86),
          border: `${stroke(2)}px solid ${chipColor}`, fontFamily: sans, fontWeight: 800, fontSize: 30, color: chipColor, whiteSpace: 'nowrap' }}>{chip.text}</div>
      </div>}

      {n && <div style={{ position: 'absolute', top: 262, left: 60, width: 820, opacity: crowdShown }}>
        {n.items.map((item, i) => {
          const at = n.at + i * every;
          if (f < at) return null;
          const depth = arrived - 1 - i;
          if (depth > 2) return null;
          const s = spring({ frame: f - at, fps: 30, durationInFrames: 10, config: { damping: 15 } });
          return (
            <div key={i} style={{ position: 'absolute', top: depth * 128, left: depth * 10, right: depth * 10, zIndex: 10 - depth,
              opacity: (1 - depth * 0.25) * s, transform: `translateY(${(1 - s) * -60}px) scale(${1 - depth * 0.03})`, transformOrigin: 'top center',
              padding: '20px 24px', borderRadius: radius(26), background: panel(0.94),
              border: `${stroke(2)}px solid ${warn && depth === 0 ? C.amber : line(0.12)}`, boxShadow: `0 18px 40px ${shade(0.45)}`,
              display: 'flex', gap: 18, alignItems: 'center' }}>
              <div style={{ width: 60, height: 60, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
                {Logo({ name: item.logo ?? n.logo, size: 60 }) ?? <div style={{ width: 60, height: 60, borderRadius: radius(16), background: C.cyan }} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: sans, fontSize: 24, color: C.secondary }}>
                  <span>{n.app}</span><span style={{ fontFamily: mono }}>{item.time}</span></div>
                <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 32, color: C.ink }}>{item.who}</div>
                <div style={{ fontFamily: sans, fontSize: 28, color: C.body, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.text}</div>
              </div>
            </div>
          );
        })}
        {n.remaining && arrived > 0 && <div style={{ position: 'absolute', top: 410, left: 0 }}>
          <Chip color={warn ? C.amber : C.green} solid>+{remaining} {n.remaining.label}</Chip>
        </div>}
      </div>}

      {scene.question && <div style={{ position: 'absolute', top: 1150, left: 60, right: 140, opacity: questionShown,
        transform: `scale(${0.85 + Math.min(1, questionShown) * 0.15})`, transformOrigin: 'left center', fontFamily: display, fontWeight: T.displayWeight,
        fontSize: 64, lineHeight: 1.05, color: T.storyText.ink, textShadow: storyShadow }}>
        {scene.question.text} {scene.question.accent && <span style={{ color: C.amber }}>{scene.question.accent}</span>}
      </div>}

      {scene.card && <div style={{ position: 'absolute', top: 300, left: 100, right: 160, opacity: cardShown, transform: `translateY(${(1 - cardShown) * 40}px)` }}>
        <div style={{ padding: '26px 30px', borderRadius: radius(28), background: panel(0.95), border: `${stroke(2)}px solid ${line(0.14)}`,
          boxShadow: `0 22px 50px ${shade(0.5)}` }}>
          <div style={{ fontFamily: sans, fontSize: 28, color: C.secondary }}>{scene.card.who}</div>
          <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 44, color: C.ink, margin: scene.card.time || scene.card.altTime ? '6px 0 16px' : '6px 0 0' }}>{scene.card.text}</div>
          {(scene.card.time || scene.card.altTime) && <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            {scene.card.time && <span style={{ fontFamily: mono, fontSize: 36, fontWeight: 700, padding: '6px 16px', borderRadius: radius(14), color: cardRing > 0.5 ? C.cyan : C.body,
              boxShadow: `0 0 0 ${cardRing * 4}px ${alpha(C.cyan, cardRing)}, 0 0 ${cardRing * 30}px ${alpha(C.cyan, cardRing * 0.6)}` }}>{scene.card.time}</span>}
            {scene.card.altTime && <span style={{ fontFamily: sans, fontSize: 26, color: C.detail, textDecoration: cardRing > 0.5 ? 'line-through' : 'none', opacity: cardRing }}>{scene.card.altTime}</span>}
          </div>}
        </div>
      </div>}

      {scene.takeaways && <Takeaways {...scene.takeaways} />}
    </AbsoluteFill>
  );
}

function Takeaways({ title, items, note }: NonNullable<StoryProps['takeaways']>) {
  const noteShown = usePop(note?.at ?? 9e9, 12);
  return (
    <>
      <SceneTitle at={title.at ?? 0} kicker={title.kicker} kickerColor={toneColor(title.tone, C.green)} color={T.storyText.ink}
        shadow={T.glow === 'hard' ? `3px 3px 0 ${T.storyText.shadow}` : `0 4px 18px ${T.storyText.shadow}`}>{title.text}</SceneTitle>
      {/* Anchor takeaways in the lower safe band above the captions (y=1520) so the character's face stays clear. */}
      <div style={{ position: 'absolute', left: 60, right: 140, bottom: 470, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {items.map(item => <TakeawayRow key={item.text} {...item} />)}
        {note && <div style={{ marginTop: 6, opacity: noteShown }}><Chip color={C.green} solid size={28}>{note.text}</Chip></div>}
      </div>
    </>
  );
}
function TakeawayRow({ text, icon, tone, at }: { text: string; icon?: string; tone: Tone; at: number }) {
  const on = usePop(at, 12);
  const color = toneColor(tone);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 18px', borderRadius: radius(20), background: panel(0.9),
      border: `${stroke(2)}px solid ${color}`, opacity: on, transform: `translateX(${(1 - on) * -40}px)`, boxShadow: glow(color, 26, '33'),
      fontFamily: sans, fontWeight: 800, fontSize: 28, lineHeight: 1.15, color: C.ink }}>
      <IconByName name={icon ?? 'circle-check'} size={34} color={color} />{text}
    </div>
  );
}

// ================================================================= PHONE
type Title = { kicker?: string; text: string; tone?: Tone; at?: number };
const KitTitle = ({ title }: { title: Title }) => (
  <SceneTitle at={title.at ?? 0} kicker={title.kicker} kickerColor={toneColor(title.tone)}>{title.text}</SceneTitle>
);
export type PhoneProps = {
  title: Title; app: { name: string; logo?: string };
  screen: { type: 'steps'; counter?: { to: number; label: string; at: number };
    items: Array<{ label: string; icon?: string; tag?: string; tone: Tone; at: number }>; result?: { text: string; tone: Tone; at: number } }
  | { type: 'chat'; title?: string; items: Array<{ who: string; text: string; time: string; logo?: string }>; highlightAt?: number; flip?: { to: string; at: number; tone: Tone } }
  | { type: 'summary'; heroLabel?: string; heroValue: string; heroTone?: Tone; change?: { to: string; tone: Tone; at: number };
      items: Array<{ label: string; value: string; icon?: string; tone?: Tone; at: number; strikeAt?: number }>;
      status?: { text: string; tone: Tone; at: number } };
  side?: { heading?: string; at?: number; gauges?: Array<{ label: string; from: number; to: number; at: number }>;
    alert?: { text: string; sub?: string; at: number; shake?: boolean } };
  notes?: Array<{ text: string; tone: Tone; solid?: boolean; at: number; until?: number }>;
  rainAt?: number;
};
export function PhoneScene({ scene }: { scene: PhoneProps }) {
  const f = useCurrentFrame();
  const { screen, side } = scene;
  const withSide = Boolean(side);
  const hasCenteredNotes = !withSide && Boolean(scene.notes?.length);
  const width = withSide ? 400 : hasCenteredNotes ? 390 : 440;
  const left = withSide ? 80 : Math.round((1080 - width) / 2);
  const alert = usePop(side?.alert?.at ?? 9e9, 10);
  const sideShown = usePop(side?.at ?? 0);
  const shake = side?.alert?.shake !== false && side?.alert && f > side.alert.at ? Math.sin(f * 2.3) * 6 * Math.max(0, 1 - (f - side.alert.at) / 30) : 0;
  const shift = contentShift([scene.title]);
  // With centered notes below the phone, keep phone bottom comfortably above y=1355 even when the title shifts down.
  const phoneTop = hasCenteredNotes ? Math.max(410, 460 - Math.max(0, shift - 20)) : 500;
  return (
    <AbsoluteFill>
      <KitTitle title={scene.title} />
      <BelowTitle shift={shift}>
      <div style={{ transform: `translateX(${shake}px)` }}>
        <IPhoneMockup look={phoneLook()} width={width} top={phoneTop} left={left}>
          <div style={{ position: 'absolute', inset: '11% 6.5% 5.5%', display: 'flex', flexDirection: 'column', gap: screen.type === 'steps' ? 16 : 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 10, borderBottom: `${stroke(1)}px solid ${line(0.1)}` }}>
              {Logo({ name: scene.app.logo, size: 44 })}
              <span style={{ fontFamily: sans, fontWeight: 800, fontSize: 30, color: C.ink }}>{screen.type === 'chat' ? screen.title ?? scene.app.name : scene.app.name}</span>
            </div>
            {screen.type === 'steps' ? <StepsScreen screen={screen} /> : screen.type === 'chat' ? <ChatScreen screen={screen} /> : <SummaryScreen screen={screen} compact={width <= 400} />}
          </div>
        </IPhoneMockup>
      </div>
      {scene.rainAt !== undefined && Array.from({ length: 26 }, (_, i) => {
        const start = scene.rainAt! + i * 5;
        const t = interpolate(f, [start, start + 22], [0, 1], clamp);
        if (t <= 0 || t >= 1) return null;
        return <div key={i} style={{ position: 'absolute', left: left + 40 + ((i * 53) % (width - 80)), top: 420 + t * 140, width: 16, height: 16,
          borderRadius: radius(8), background: C.cyan, boxShadow: glow(C.cyan, 14), opacity: 1 - t * 0.6 }} />;
      })}
      {side && <div style={{ opacity: sideShown }}>
        {side.heading && <div style={{ position: 'absolute', left: 540, top: 560, fontFamily: mono, fontSize: 24, letterSpacing: 2, color: C.secondary }}>{side.heading}</div>}
        {side.gauges?.map((g, i) => {
          const v = interpolate(f, [g.at, g.at + 33], [g.from, g.to], ease);
          return <Gauge key={g.label} x={540} y={620 + i * 120} w={400} label={g.label} value={v} color={v > 70 ? C.red : v < 30 ? C.green : C.cyan} />;
        })}
        {side.alert && f >= side.alert.at && <div style={{ position: 'absolute', left: 540, top: 620 + (side.gauges?.length ?? 0) * 120 + 20,
          opacity: alert, transform: `scale(${0.8 + alert * 0.2})`, transformOrigin: 'left top' }}>
          <Chip color={C.red} solid size={34}>⚠ {side.alert.text}</Chip>
          {side.alert.sub && <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 30, color: C.secondary, marginTop: 16, width: 400 }}>{side.alert.sub}</div>}
        </div>}
      </div>}
      {withSide && <Notes notes={scene.notes} top={1190} left={540} />}
      </BelowTitle>
      {/* Centered phone notes sit cleanly below the phone bezel (bottom <=1340) and above captions (y=1520). */}
      {!withSide && <Notes notes={scene.notes} top={1395} centered />}
    </AbsoluteFill>
  );
}
function StepsScreen({ screen }: { screen: Extract<PhoneProps['screen'], { type: 'steps' }> }) {
  const f = useCurrentFrame();
  const result = usePop(screen.result?.at ?? 9e9, 10);
  return (
    <>
      {screen.counter && <div style={{ fontFamily: mono, fontWeight: 800, fontSize: 44, color: f >= screen.counter.at ? C.cyan : C.secondary }}>
        {Math.round(interpolate(f, [screen.counter.at, screen.counter.at + 37], [0, screen.counter.to], ease)).toLocaleString('en-IN')} {screen.counter.label}
      </div>}
      {screen.items.map(step => {
        const on = interpolate(f, [step.at, step.at + 10], [0, 1], clamp);
        const color = toneColor(step.tone);
        return (
          <div key={step.label} style={{ padding: '16px 18px', borderRadius: radius(18), background: C.elevated, opacity: 0.35 + on * 0.65,
            border: `${stroke(2)}px solid ${on > 0.5 ? color : line(0.1)}`, display: 'flex', alignItems: 'center', gap: 14,
            fontFamily: sans, fontWeight: 800, fontSize: 28, color: C.ink, boxShadow: on > 0.5 ? glow(color, 24, '55') : 'none' }}>
            {/* An emoji is drawn as text; anything else is an icon name ("user", "bank"). */}
            {step.icon && (/^[\x20-\x7e]+$/.test(step.icon)
              ? <IconByName name={step.icon} size={30} color={color} />
              : <span style={{ fontSize: 30 }}>{step.icon}</span>)}{step.label}
            <span style={{ marginLeft: 'auto', fontFamily: mono, fontSize: 24, color }}>{on > 0.5 ? step.tag ?? '' : ''}</span>
          </div>
        );
      })}
      {screen.result && f >= screen.result.at && <div style={{ marginTop: 'auto', textAlign: 'center', fontFamily: sans, fontWeight: 900,
        fontSize: screen.result.text.length > 22 ? 28 : 36, lineHeight: 1.15, color: toneColor(screen.result.tone), opacity: result }}>{screen.result.text}</div>}
    </>
  );
}
function ChatScreen({ screen }: { screen: Extract<PhoneProps['screen'], { type: 'chat' }> }) {
  const f = useCurrentFrame();
  return (
    <>
      {screen.items.map((item, i) => {
        const flipped = screen.flip ? f >= screen.flip.at + i * 8 + 5 : false;
        const lit = screen.highlightAt !== undefined && f >= screen.highlightAt && (!screen.flip || f < screen.flip.at);
        return (
          <div key={item.who + i} style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            {(item.logo ? Logo({ name: item.logo, size: 56 }) : null) ?? <Avatar name={item.who} hue={hueOf(item.who)} size={56} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 28, color: C.ink }}>{item.who}</div>
              <div style={{ fontFamily: sans, fontSize: 24, color: C.secondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.text}</div>
            </div>
            <div style={{ fontFamily: mono, fontWeight: 700, fontSize: 20, textAlign: 'right', width: 150, whiteSpace: 'nowrap',
              color: flipped ? toneColor(screen.flip!.tone) : lit ? C.cyan : C.secondary }}>{flipped ? screen.flip!.to : item.time}</div>
          </div>
        );
      })}
    </>
  );
}
function SummaryScreen({ screen, compact = false }: { screen: Extract<PhoneProps['screen'], { type: 'summary' }>; compact?: boolean }) {
  const f = useCurrentFrame();
  const changed = Boolean(screen.change && f >= screen.change.at);
  const statusOn = usePop(screen.status?.at ?? 9e9, 10);
  const heroColor = toneColor(changed ? screen.change!.tone : screen.heroTone, C.ink);
  return (
    <>
      <div style={{ padding: '14px 16px', borderRadius: radius(20), background: C.elevated, border: `${stroke(2)}px solid ${changed ? heroColor : line(0.14)}`,
        boxShadow: changed ? glow(heroColor, 24, '44') : 'none', textAlign: 'center' }}>
        {screen.heroLabel && <div style={{ fontFamily: mono, fontSize: 20, letterSpacing: 1.5, color: C.secondary }}>{screen.heroLabel.toUpperCase()}</div>}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'baseline', flexWrap: 'nowrap', gap: 10, marginTop: 4 }}>
          {changed && <span style={{ fontFamily: mono, fontWeight: 700, whiteSpace: 'nowrap',
            fontSize: (screen.heroValue.length + screen.change!.to.length) > 12 ? 19 : 24, color: C.detail, textDecoration: 'line-through' }}>{screen.heroValue}</span>}
          <span style={{ fontFamily: mono, fontWeight: 900, whiteSpace: 'nowrap', lineHeight: 1.05, color: heroColor,
            fontSize: changed ? ((screen.heroValue.length + screen.change!.to.length) > 12 ? 30 : 38) : (screen.heroValue.length > 10 ? 36 : 46) }}>{changed ? screen.change!.to : screen.heroValue}</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {screen.items.map((item, i) => {
          const on = interpolate(f, [item.at, item.at + 10], [0, 1], clamp);
          const struck = item.strikeAt !== undefined && f >= item.strikeAt;
          const color = toneColor(item.tone, C.cyan);
          return (
            <div key={item.label + i} style={{ display: 'flex', alignItems: 'center', gap: compact ? 8 : 10, padding: compact ? '9px 10px' : '10px 12px', borderRadius: radius(14),
              background: line(0.05), border: `${stroke(1)}px solid ${on > 0.5 ? alpha(color, 0.45) : line(0.08)}`, opacity: 0.25 + on * 0.75 }}>
              {item.icon && <div style={{ flexShrink: 0 }}><IconByName name={item.icon} size={compact ? 21 : 24} color={color} /></div>}
              <span style={{ fontFamily: sans, fontWeight: 700, fontSize: compact ? 19 : 21, lineHeight: 1.15, color: C.ink, flex: 1, minWidth: 0, overflowWrap: 'break-word',
                textDecoration: struck ? 'line-through' : 'none' }}>{item.label}</span>
              <span style={{ fontFamily: mono, fontWeight: 800, fontSize: compact ? 17 : 19, lineHeight: 1.12, color: struck ? C.detail : color, flexShrink: 0, maxWidth: '46%', textAlign: 'right',
                textDecoration: struck ? 'line-through' : 'none' }}>{item.value}</span>
            </div>
          );
        })}
      </div>
      {screen.status && f >= screen.status.at && (
        <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'center', opacity: statusOn, transform: `scale(${0.85 + statusOn * 0.15})` }}>
          <Chip color={toneColor(screen.status.tone)} solid size={26}>{screen.status.text}</Chip>
        </div>
      )}
    </>
  );
}

function Notes({ notes, top, left = 60, width, centered }: { notes?: Array<{ text: string; tone: Tone; solid?: boolean; at: number; until?: number; sub?: string; strike?: boolean }>; top: number; left?: number; width?: number; centered?: boolean }) {
  const frame = useCurrentFrame();
  if (!notes?.length) return null;
  if (centered) {
    // Show at most 1 active bottom note (latest replaces earlier, like focusChip) so notes can never stack into content above.
    const latestNote = notes.filter(n => frame >= (n.at ?? 0) && (n.until === undefined || frame < n.until)).at(-1);
    return latestNote ? <NoteChip key={`${latestNote.at}-${latestNote.text}`} note={latestNote} top={top} left={left} width={width} centered /> : null;
  }
  return <>{notes.map((note, i) => <NoteChip key={i} note={note} top={top + i * (width ? 200 : 76)} left={left} width={width} />)}</>;
}
function NoteChip({ note, top, left, width, centered }: { note: { text: string; tone: Tone; solid?: boolean; at: number; until?: number; sub?: string; strike?: boolean }; top: number; left: number; width?: number; centered?: boolean }) {
  const shown = useShown(note.at, note.until);
  const color = toneColor(note.tone);
  if (width) {
    return (
      <div style={{ position: 'absolute', left, top, width, opacity: shown }}>
        <div style={{ boxSizing: 'border-box', padding: 18, borderRadius: radius(20), border: `${stroke(2)}px solid ${color}`, background: glass(0.9), fontFamily: sans, fontWeight: 800, fontSize: 28, color }}>
          {note.text}
          {note.sub && <div style={{ fontSize: 26, color: C.secondary, fontWeight: 700, marginTop: 8, textDecoration: note.strike ? 'line-through' : 'none' }}>{note.sub}</div>}
        </div>
      </div>
    );
  }
  if (centered) {
    return (
      <div style={{ position: 'absolute', left: 50, right: 50, top, display: 'flex', justifyContent: 'center', opacity: shown }}>
        <Chip color={color} solid={note.solid} size={note.text.length > 30 ? 26 : 29} style={{ whiteSpace: 'normal', textAlign: 'center', maxWidth: 940 }}>{note.text}</Chip>
      </div>
    );
  }
  return <div style={{ position: 'absolute', left, top, opacity: shown }}><Chip color={color} solid={note.solid} size={30}>{note.text}</Chip></div>;
}

// ================================================================= CARDS
export type CardsProps = { title: Title; items: Array<{ title: string; icon?: string; tone: Tone; at: number; note?: string; doneAt?: number }> };
export function CardsScene({ scene }: { scene: CardsProps }) {
  const gap = scene.items.length > 3 ? 190 : 230;
  const height = scene.items.length > 3 ? 160 : 190;
  const shift = contentShift([scene.title]);
  return (
    <AbsoluteFill>
      <KitTitle title={scene.title} />
      <BelowTitle shift={shift + fitOffset((scene.items.length - 1) * gap + height, 520, shift)}>
        {scene.items.map((item, i) => <CardRow key={item.title} item={item} index={i} top={520 + i * gap} height={height} />)}
      </BelowTitle>
    </AbsoluteFill>
  );
}
function CardRow({ item, index, top, height }: { item: CardsProps['items'][number]; index: number; top: number; height: number }) {
  const f = useCurrentFrame();
  const appear = usePop(item.at, 14);
  const done = usePop(item.doneAt ?? 9e9, 10);
  const color = toneColor(item.tone);
  const lit = (f >= item.at && f < item.at + 40) || done > 0.5;
  return (
    <div style={{ position: 'absolute', left: 60, width: 880, top, height, opacity: appear, transform: `translateX(${(1 - appear) * -60}px)`,
      borderRadius: radius(28), boxSizing: 'border-box', padding: '0 34px', background: `linear-gradient(160deg, ${C.elevated}, ${C.surface})`,
      border: `${stroke(2)}px solid ${lit ? color : line(0.12)}`, boxShadow: done > 0.5 ? glow(color, 34, '44') : `0 20px 44px ${shade(0.4)}`,
      display: 'flex', alignItems: 'center', gap: 28 }}>
      <div style={{ fontFamily: mono, fontWeight: 800, fontSize: 40, color }}>0{index + 1}</div>
      {item.icon && <IconByName name={item.icon} size={56} color={color} />}
      <div style={{ flex: 1 }}>
        <div style={{ fontFamily: sans, fontWeight: 900, fontSize: 40, color: C.ink }}>{item.title}</div>
        {item.note && <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 30, color, opacity: item.doneAt === undefined ? appear : done, marginTop: 6 }}>{item.note}</div>}
      </div>
      <div style={{ opacity: done, transform: `scale(${done})` }}><Icon.check size={56} /></div>
    </div>
  );
}

// ================================================================= FLOW
type FlowNode = { id: string; kind: 'person' | 'service' | 'store' | 'device'; label: string; sub?: string; logo?: string; icon?: string; look?: string; col: number; row: number; at?: number };
/** How full a store is: its live count against the highest count it reaches in this scene. */
function fillOf(id: string, count: number | undefined, events: FlowEvent[]) {
  const top = Math.max(0, ...events.filter(e => e.type === 'count' && e.node === id).map(e => (e as { to: number }).to));
  return top > 0 && count !== undefined ? count / top : 0;
}
type FlowEvent =
  | { type: 'packet'; from: string; to: string; at: number; until?: number; label?: string; tone?: Tone; lock?: boolean; count?: number; every?: number; fail?: boolean; holdUntil?: number }
  | { type: 'state'; node: string; state: State; sub?: string; at: number }
  | { type: 'count'; node: string; from?: number; to: number; at: number; until?: number }
  | { type: 'badge'; node: string; text: string; tone: Tone; at: number; until?: number }
  | { type: 'break'; from: string; to: string; at: number; until?: number }
  | { type: 'note'; text: string; tone: Tone; solid?: boolean; place?: 'bottom' | 'left'; sub?: string; strike?: boolean; at: number; until?: number }
  | { type: 'tag'; node: string; text: string; tone?: Tone; lock?: boolean; at: number; until?: number };
export type FlowProps = {
  titles: Title[]; frame?: 'none' | 'phone'; nodes: FlowNode[];
  links: Array<{ from: string; to: string; at?: number; twoWay?: boolean }>;
  ticker?: Array<{ text: string; tone: Tone; at: number }>;
  lists?: Array<{ title: string; at?: number; rows: Array<{ id: string; at?: number; states: Array<{ text: string; tone: Tone; at: number }> }> }>;
  events: FlowEvent[];
};

type Box = { x: number; y: number; w: number; h: number };
function layout(scene: FlowProps): Map<string, Box> {
  const inPhone = scene.frame === 'phone';
  const cols = scene.lists?.length ? [300, 300] : [300, 760];
  const hasRow2Store = scene.nodes.some(n => n.row === 2 && n.kind === 'store');
  const rows = inPhone ? [640, 860, 1130] : hasRow2Store ? [495, 775, 1065] : [545, 845, 1160];
  // Nodes that all sit in one column are centred rather than left on one side of an empty screen.
  const oneColumn = !scene.lists?.length && new Set(scene.nodes.map(node => node.col)).size === 1;
  return new Map(scene.nodes.map(node => {
    const x = inPhone || oneColumn ? 540 : cols[node.col];
    const y = rows[node.row];
    const drawn = node.kind === 'store' && node.look && node.look !== 'cylinder';
    const size = node.kind === 'store' ? (drawn ? { w: inPhone ? 320 : 300, h: inPhone ? 240 : 270 } : { w: inPhone ? 300 : 260, h: inPhone ? 210 : 230 })
      : inPhone ? { w: 380, h: node.kind === 'service' ? 130 : 110 } : { w: 340, h: node.kind === 'service' ? 160 : 140 };
    return [node.id, { x, y, ...size }];
  }));
}
function route(a: Box, b: Box, lane = 0): Pt[] {
  if (Math.abs(a.x - b.x) < 2) {
    const down = b.y > a.y;
    return [[a.x + lane, a.y + (down ? a.h / 2 : -a.h / 2)], [b.x + lane, b.y + (down ? -b.h / 2 : b.h / 2)]];
  }
  if (Math.abs(a.y - b.y) < 2) {
    const right = b.x > a.x;
    return [[a.x + (right ? a.w / 2 : -a.w / 2), a.y + lane], [b.x + (right ? -b.w / 2 : b.w / 2), b.y + lane]];
  }
  const down = b.y > a.y;
  const right = b.x > a.x;
  return [[a.x, a.y + (down ? a.h / 2 : -a.h / 2)], [a.x, b.y], [b.x + (right ? -b.w / 2 : b.w / 2), b.y]];
}

export function FlowScene({ scene }: { scene: FlowProps }) {
  const f = useCurrentFrame();
  const boxes = layout(scene);
  const inPhone = scene.frame === 'phone';
  // A flow using only the top rows moves down into the free space; inside a phone or with side ledgers the layout is fixed.
  const titleShift = contentShift(scene.titles);
  const used = [...boxes.values()];
  const flowTop = Math.min(...used.map(box => box.y - box.h / 2));
  // Keep the bottom note clear of row-2 tall stores even when a 2-line title shifts BelowTitle down.
  const hasRow2Store = scene.nodes.some(n => n.row === 2 && n.kind === 'store');
  const flowShift = titleShift + (inPhone || scene.lists?.length || scene.ticker?.length || hasRow2Store ? 0
    : fitOffset(Math.max(...used.map(box => box.y + box.h / 2)) - flowTop, flowTop, titleShift));
  const linkOf = (from: string, to: string) => scene.links.find(l => (l.from === from && l.to === to) || (l.from === to && l.to === from));
  const pathFor = (from: string, to: string) => {
    const link = linkOf(from, to);
    const reverse = link && link.from !== from;
    const lane = link?.twoWay ? (reverse ? 40 : -40) : 0;
    return route(boxes.get(from)!, boxes.get(to)!, lane);
  };
  const packets = scene.events.filter((e): e is Extract<FlowEvent, { type: 'packet' }> => e.type === 'packet').flatMap(e => {
    const n = e.count ?? 1;
    const span = (e.until ?? e.at + 36) - e.at;
    return Array.from({ length: n }, (_, i) => ({ ...e, at: e.at + i * (e.every ?? 6), until: e.at + i * (e.every ?? 6) + span, label: i === 0 ? e.label : undefined }));
  });
  const nodeState = (id: string) => scene.events.filter((e): e is Extract<FlowEvent, { type: 'state' }> => e.type === 'state' && e.node === id && f >= e.at).at(-1);
  const counts = (id: string) => {
    let value: number | undefined;
    for (const e of scene.events) {
      if (e.type !== 'count' || e.node !== id || f < e.at) continue;
      value = Math.round(interpolate(f, [e.at, e.until ?? e.at + 30], [e.from ?? value ?? 0, e.to], ease));
    }
    return value;
  };
  const title = latest(scene.titles.map(t => ({ ...t, at: t.at ?? 0 })), f) ?? { ...scene.titles[0], at: 0 };
  const tick = latest(scene.ticker, f);
  const notes = scene.events.filter((e): e is Extract<FlowEvent, { type: 'note' }> => e.type === 'note');
  // Left-margin notes only clear centered single-column flows; route them to the bottom stack in 2-col, phone, or ledger layouts.
  const canPlaceLeft = !inPhone && !scene.lists?.length && new Set(scene.nodes.map(node => node.col)).size === 1;
  const leftNotes = canPlaceLeft ? notes.filter(n => n.place === 'left') : [];
  const bottomNotes = canPlaceLeft ? notes.filter(n => n.place !== 'left') : notes;
  return (
    <AbsoluteFill>
      <TitleSwap key={title.text} title={title} />
      <BelowTitle shift={flowShift}>
      {inPhone && <IPhoneMockup look={phoneLook()} width={430} top={470} left={325}><div /></IPhoneMockup>}
      {tick && <div style={{ position: 'absolute', left: 620, top: 440 }}>
        <Chip color={toneColor(tick.tone)} size={32}><Icon.clock size={30} color={toneColor(tick.tone)} />{tick.text}</Chip>
      </div>}
      {scene.links.map(link => {
        const active = packets.find(p => linkOf(p.from, p.to) === link && f >= p.at && f <= p.until + 6);
        const broken = scene.events.some(e => e.type === 'break' && linkOf(e.from, e.to) === link && f >= e.at && (e.until === undefined || f < e.until));
        const show = (id: string) => scene.nodes.find(n => n.id === id)?.at ?? 0;
        const at = link.at ?? Math.max(show(link.from), show(link.to));
        const lanes = link.twoWay ? [pathFor(link.from, link.to), pathFor(link.to, link.from)] : [pathFor(link.from, link.to)];
        return lanes.map((points, i) => <LinkLine key={`${link.from}-${link.to}-${i}`} points={points} at={at} broken={broken}
          active={Boolean(active && (lanes.length === 1 || (i === 0) === (active.from === link.from)))} color={toneColor(active?.tone)} />);
      })}
      {scene.nodes.map(node => <FlowNodeView key={node.id} node={node} box={boxes.get(node.id)!} state={nodeState(node.id)} count={counts(node.id)}
        events={scene.events} inPhone={inPhone} />)}
      {packets.map((p, i) => <Packet key={i} points={pathFor(p.from, p.to)} from={p.at} to={p.until} label={p.label} color={toneColor(p.tone)}
        lock={p.lock} failAt={p.fail ? 0.5 : undefined} hold={p.fail ? f < (p.holdUntil ?? p.until + 30) : false} />)}
      {scene.lists?.map((list, i) => <Ledger key={list.title} list={list} top={i === 0 ? 560 : 1000} />)}
      <Notes notes={leftNotes} top={560} left={60} width={240} />
      </BelowTitle>
      {/* Keep bottom notes in fixed screen space below row-2 store labels and above captions (y=1520). */}
      <Notes notes={bottomNotes} top={1395} centered />
    </AbsoluteFill>
  );
}
function TitleSwap({ title }: { title: Title & { at: number } }) {
  return <SceneTitle at={title.at} kicker={title.kicker} kickerColor={toneColor(title.tone)}>{title.text}</SceneTitle>;
}
function LinkLine({ points, at, broken, active, color }: { points: Pt[]; at: number; broken: boolean; active: boolean; color: string }) {
  const appear = usePop(at);
  return <Route points={points} appear={appear} broken={broken} active={active} color={active ? color : line(0.22)} />;
}
function FlowNodeView({ node, box, state, count, events, inPhone }: {
  node: FlowNode; box: Box; state?: { state: State; sub?: string }; count?: number; events: FlowEvent[]; inPhone: boolean;
}) {
  const f = useCurrentFrame();
  const appear = usePop(node.at ?? 0);
  const badges = events.filter((e): e is Extract<FlowEvent, { type: 'badge' }> => e.type === 'badge' && e.node === node.id && f >= e.at && (e.until === undefined || f < e.until));
  const tags = events.filter((e): e is Extract<FlowEvent, { type: 'tag' }> => e.type === 'tag' && e.node === node.id && f >= e.at && (e.until === undefined || f < e.until));
  const badge = badges.at(-1);
  const tag = tags.at(-1);
  const s = state?.state ?? 'idle';
  const color = toneColor(undefined, s === 'idle' ? C.secondary : undefined);
  // A brand without a logo yet falls back to the same neutral icon as a generic node.
  const visual = (node.logo ? Logo({ name: node.logo, size: inPhone ? 48 : 66 }) : null)
    ?? (node.kind === 'person' ? <Avatar name={node.label} hue={hueOf(node.label)} size={inPhone ? 52 : 66} />
    : <IconByName name={node.icon ?? (node.kind === 'device' ? 'smartphone' : 'circle-dot')} size={inPhone ? 44 : 56}
      color={{ idle: C.secondary, active: C.cyan, processing: C.purple, success: C.green, warning: C.amber, error: C.red, dim: C.detail }[s] ?? color} />);
  const badgeView = badge && <Chip color={toneColor(badge.tone)} solid size={26}>{badge.text}</Chip>;
  return (
    <>
      {node.kind === 'store'
        ? <StoreView look={node.look} x={box.x} y={box.y} w={box.w} h={box.h} title={node.label} count={count?.toLocaleString('en-IN')} appear={appear} state={s}
            badge={badgeView} fill={fillOf(node.id, count, events)} />
        : <Node x={box.x} y={box.y} w={box.w} h={box.h} appear={appear} state={s} icon={visual} title={node.label} sub={state?.sub ?? node.sub} badge={badgeView} />}
      {node.kind === 'store' && node.logo && Logo({ name: node.logo, size: 1 }) && (
        <div style={{ position: 'absolute', left: box.x - 24, top: box.y - box.h / 2 - 30, opacity: appear }}>{Logo({ name: node.logo, size: 48 })}</div>
      )}
      {tag && <div style={{ position: 'absolute', left: box.x - box.w / 2, top: box.y + box.h / 2 + 8 }}>
        <Chip color={toneColor(tag.tone)} size={26}>{tag.lock && <Icon.lock size={24} color={toneColor(tag.tone)} />}{tag.text}</Chip>
      </div>}
    </>
  );
}
function Ledger({ list, top }: { list: NonNullable<FlowProps['lists']>[number]; top: number }) {
  const f = useCurrentFrame();
  const shown = usePop(list.at ?? 0);
  return (
    <div style={{ position: 'absolute', left: 560, top, width: 380, opacity: shown }}>
      <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 28, color: C.secondary, marginBottom: 12 }}>{list.title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.rows.map(row => {
          const state = latest(row.states, f) ?? row.states[0];
          const color = toneColor(state.tone);
          const visible = f >= (row.at ?? list.at ?? 0);
          return (
            <div key={row.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 18px', borderRadius: radius(14),
              background: line(0.05), border: `${stroke(2)}px solid ${color}55`, fontFamily: mono, fontSize: 26, fontWeight: 800, opacity: visible ? 1 : 0 }}>
              <span style={{ color: C.ink }}>{row.id}</span><span style={{ color }}>{state.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}


// ================================================================= STORE LOOKS
// A flow "store" node: the database cylinder (tech) or a container that suits the genre, filled by the node's live count.
const lookIcon: Record<string, string> = { piggy: 'piggy-bank', wallet: 'wallet', bank: 'landmark', vault: 'vault', book: 'book-open', globe: 'earth', box: 'package' };
export function StoreView({ look, x, y, w, h, title, count, state, appear, badge, fill }: {
  look?: string; x: number; y: number; w: number; h: number; title: string; count?: string; state: State; appear: number; badge?: React.ReactNode; fill: number;
}) {
  if (!look || look === 'cylinder') return <Cylinder x={x} y={y} w={w} h={h} title={title} count={count} appear={appear} state={state} badge={badge} />;
  const lit = state !== 'idle' && state !== 'dim';
  const color = lit ? toneColor(({ active: 'cyan', processing: 'purple', success: 'green', warning: 'amber', error: 'red' } as const)[state as 'active'] ?? 'cyan') : C.secondary;
  const level = Math.max(0, Math.min(1, fill));
  const label = count !== undefined ? 76 : 36;
  const art = Math.max(90, h - label - 6);
  const ink = T.glow === 'hard' || T.sketch ? C.ink : color;
  return (
    <div style={{ position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h, opacity: appear, transform: `scale(${0.9 + appear * 0.1})` }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: art, display: 'grid', placeItems: 'center',
        filter: lit ? dropGlow(color, 16, '66') : 'none' }}>
        {look === 'jar' ? <Jar size={art} level={level} ink={ink} />
          : look === 'beaker' ? <Beaker size={art} level={level} ink={ink} liquid={lit ? color : C.cyan} />
          : <div style={{ position: 'relative', width: art, height: art, borderRadius: radius(28), background: `linear-gradient(160deg, ${C.elevated}, ${C.surface})`,
              border: `${stroke(2)}px solid ${lit ? color : line(0.18)}`, boxShadow: lit ? glow(color, 28, '44') : `0 14px 30px ${shade(0.35)}`, overflow: 'hidden',
              display: 'grid', placeItems: 'center' }}>
              <IconByName name={lookIcon[look] ?? 'package'} size={art * 0.58} color={lit ? color : C.ink} />
              <div style={{ position: 'absolute', left: 0, bottom: 0, height: 10, width: `${level * 100}%`, background: lit ? color : C.cyan }} />
            </div>}
      </div>
      <div style={{ position: 'absolute', left: -20, right: -20, bottom: 0, height: label, textAlign: 'center', fontFamily: sans }}>
        <div style={{ fontWeight: 800, fontSize: 28, color: C.ink, lineHeight: 1.1 }}>{title}</div>
        {count !== undefined && <div style={{ fontFamily: mono, fontWeight: 800, fontSize: 36, lineHeight: 1.1, color: lit ? color : C.cyan, marginTop: 2 }}>{count}</div>}
      </div>
      {badge && <div style={{ position: 'absolute', top: -26, right: -30 }}>{badge}</div>}
    </div>
  );
}
/** Glass jar that fills with coins from the bottom. */
function Jar({ size, level, ink }: { size: number; level: number; ink: string }) {
  const rows = 6;
  const filled = level * rows;
  return (
    <svg width={size * 0.82} height={size} viewBox="0 0 82 100" style={{ overflow: 'visible' }}>
      <defs><clipPath id="jar-body"><path d="M14 26 Q8 30 8 40 V88 Q8 96 18 96 H64 Q74 96 74 88 V40 Q74 30 68 26 Z" /></clipPath></defs>
      <g clipPath="url(#jar-body)">
        <rect x="0" y="0" width="82" height="100" fill={alpha(C.cyan, 0.08)} />
        {Array.from({ length: rows }, (_, r) => {
          const part = Math.max(0, Math.min(1, filled - r));
          if (!part) return null;
          return Array.from({ length: 5 }, (_, c) => (
            <ellipse key={`${r}-${c}`} cx={14 + c * 13.5 + (r % 2) * 6} cy={92 - r * 10.5 + (1 - part) * 8} rx="8" ry="4.6"
              fill={C.amber} stroke={T.glow === 'hard' || T.sketch ? C.ink : '#B45309'} strokeWidth="1.4" opacity={part} />
          ));
        })}
      </g>
      <path d="M14 26 Q8 30 8 40 V88 Q8 96 18 96 H64 Q74 96 74 88 V40 Q74 30 68 26 Z" fill="none" stroke={ink} strokeWidth="3" strokeLinejoin="round" />
      <rect x="16" y="12" width="50" height="14" rx="4" fill={C.elevated} stroke={ink} strokeWidth="3" />
      <path d="M22 38 V80" stroke={T.glow === 'neon' ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.7)'} strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
/** Lab flask that fills with liquid. */
function Beaker({ size, level, ink, liquid }: { size: number; level: number; ink: string; liquid: string }) {
  const top = 92 - level * 58;
  return (
    <svg width={size * 0.82} height={size} viewBox="0 0 82 100" style={{ overflow: 'visible' }}>
      <defs><clipPath id="beaker-body"><path d="M30 8 V36 L8 86 Q6 96 16 96 H66 Q76 96 74 86 L52 36 V8 Z" /></clipPath></defs>
      <g clipPath="url(#beaker-body)">
        <rect x="0" y={top} width="82" height={100 - top} fill={alpha(liquid, 0.75)} />
        {level > 0.05 && [20, 40, 58].map((cx, i) => <circle key={i} cx={cx} cy={top + 8 + i * 6} r={2.5 + i} fill="rgba(255,255,255,0.55)" />)}
      </g>
      <path d="M30 8 V36 L8 86 Q6 96 16 96 H66 Q76 96 74 86 L52 36 V8 Z" fill="none" stroke={ink} strokeWidth="3" strokeLinejoin="round" />
      <path d="M24 8 H58" stroke={ink} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

// ================================================================= RECORD
export type RecordProps = {
  title: Title; header: { who: string; text: string; logo?: string };
  fields: Array<{ key: string; value: string; tone: Tone; at?: number; lockAt?: number; strikeAt?: number }>;
  timeline?: { from: string; to: string; note?: string; at: number; endAt: number };
  note?: { text: string; tone: Tone; at: number };
};
export function RecordScene({ scene }: { scene: RecordProps }) {
  const f = useCurrentFrame();
  const anyLock = scene.fields.some(field => field.lockAt !== undefined && f >= field.lockAt);
  const tl = scene.timeline;
  const tlShown = usePop(tl?.at ?? 9e9);
  const tlEnd = usePop(tl?.endAt ?? 9e9);
  const dot = tl ? interpolate(f, [tl.endAt, tl.endAt + 40], [0, 1], ease) : 0;
  // The card grows with its fields, so the timeline and the note are placed below its real height (they used to overlap the last rows).
  const cardBottom = 580 + 60 + 94 + scene.fields.length * 78 + (scene.fields.length - 1) * 14;
  // Estimated height of the whole block, used only to centre it in the free space.
  const blockBottom = cardBottom + (tl ? 124 : 0) + (scene.note ? 108 : 0);
  const shift = contentShift([scene.title]);
  return (
    <AbsoluteFill>
      <KitTitle title={scene.title} />
      <BelowTitle shift={shift + fitOffset(blockBottom - 580, 580, shift)}>
      {/* Card, timeline and note stack in one column, so the timeline follows the card's real height in every look's fonts. */}
      <div style={{ position: 'absolute', left: 60, width: 880, top: 580, display: 'flex', flexDirection: 'column', gap: 44 }}>
      <div style={{ position: 'relative', padding: 30, borderRadius: radius(30), boxSizing: 'border-box',
        background: `linear-gradient(160deg, ${C.elevated}, ${C.surface})`, border: `${stroke(2)}px solid ${anyLock ? C.green : line(0.14)}`,
        boxShadow: `0 24px 54px ${shade(0.5)}`, opacity: usePop(0) }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 22 }}>
          <Avatar name={scene.header.who} hue={hueOf(scene.header.who)} size={72} />
          <div>
            <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 34, color: C.ink }}>{scene.header.who}</div>
            <div style={{ fontFamily: sans, fontSize: 40, color: C.ink, fontWeight: 600 }}>{scene.header.text}</div>
          </div>
          <div style={{ marginLeft: 'auto' }}>{Logo({ name: scene.header.logo, size: 60 })}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {scene.fields.map(field => <RecordField key={field.key} field={field} />)}
        </div>
      </div>
      {tl && <div style={{ position: 'relative', marginLeft: 40, width: 800, height: 80, flexShrink: 0, opacity: tlShown }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 18, height: 4, background: line(0.15) }} />
        <div style={{ position: 'absolute', left: 0, width: `${dot * 100}%`, top: 18, height: 4, background: C.amber, boxShadow: glow(C.amber, 12) }} />
        <div style={{ position: 'absolute', left: -12, top: 8, width: 24, height: 24, borderRadius: radius(12), background: C.green }} />
        <div style={{ position: 'absolute', right: -12, top: 8, width: 24, height: 24, borderRadius: radius(12), background: tlEnd > 0.5 ? C.amber : line(0.2) }} />
        <div style={{ position: 'absolute', left: -20, top: 44, fontFamily: mono, fontSize: 24, color: C.green }}>{tl.from}</div>
        <div style={{ position: 'absolute', right: -20, top: 44, fontFamily: mono, fontSize: 24, color: C.amber, opacity: tlEnd }}>{tl.to}</div>
        {tl.note && <div style={{ position: 'absolute', left: '50%', top: 44, transform: 'translateX(-50%)', fontFamily: sans, fontWeight: 700, fontSize: 24, color: C.secondary, opacity: tlEnd }}>{tl.note}</div>}
      </div>}
      {scene.note && <div style={{ position: 'relative', height: 64, flexShrink: 0 }}><Notes notes={[scene.note]} top={0} left={0} /></div>}
      </div>
      </BelowTitle>
    </AbsoluteFill>
  );
}
function RecordField({ field }: { field: RecordProps['fields'][number] }) {
  const f = useCurrentFrame();
  const pop = usePop(field.at ?? -100, 12);
  const on = field.at === undefined ? 1 : pop;
  const locked = field.lockAt !== undefined && f >= field.lockAt;
  const struck = field.strikeAt !== undefined && f >= field.strikeAt;
  const color = toneColor(field.tone);
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderRadius: radius(18),
      background: line(0.04), border: `${stroke(2)}px solid ${on > 0.5 ? color : line(0.08)}`, boxShadow: on > 0.5 ? glow(color, 26, '44') : 'none' }}>
      <span style={{ fontFamily: mono, fontSize: 30, color: C.secondary }}>{field.key}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontFamily: mono, fontWeight: 800, fontSize: 32, color: on > 0.5 ? color : C.detail,
        textDecoration: struck ? 'line-through' : 'none' }}>
        {locked && <Icon.lock size={30} color={C.green} />}{on > 0.5 ? field.value : '—'}
      </span>
    </div>
  );
}

// ================================================================= WINDOW
export type WindowProps = { title: Title; store: string; total: string; visible: number; at: number; label: string;
  gauge?: { label: string; from: number; to: number; at: number }; teaser?: { text: string; emoji?: string; at: number } };
export function WindowScene({ scene }: { scene: WindowProps }) {
  const f = useCurrentFrame();
  const win = usePop(scene.at, 14);
  const load = scene.gauge ? interpolate(f, [scene.gauge.at, scene.gauge.at + 30], [scene.gauge.from, scene.gauge.to], ease) : 0;
  const dim = scene.teaser ? interpolate(f, [scene.teaser.at - 15, scene.teaser.at], [1, 0.25], clamp) : 1;
  const teaser = usePop(scene.teaser?.at ?? 9e9, 12);
  const first = 10;
  return (
    <AbsoluteFill>
      <div style={{ opacity: dim }}>
        <KitTitle title={scene.title} />
        <BelowTitle shift={contentShift([scene.title])}>
        <IPhoneMockup look={phoneLook()} width={400} top={520} left={70}>
          <div style={{ position: 'absolute', inset: '9% 6% 6%', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {Array.from({ length: scene.visible }, (_, i) => (
              <div key={i} style={{ height: 70, borderRadius: radius(14), background: C.elevated, display: 'flex', alignItems: 'center', gap: 12, padding: '0 12px',
                border: `${stroke(2)}px solid ${win > 0.5 ? C.cyan + '88' : 'transparent'}` }}>
                <Avatar name={'RMBPANDKSV'[i]} hue={i * 40} size={44} />
                <div style={{ flex: 1, height: 12, borderRadius: radius(6), background: line(0.18) }} />
              </div>
            ))}
          </div>
        </IPhoneMockup>
        <div style={{ position: 'absolute', left: 560, top: 520, width: 380 }}>
          <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 30, color: C.ink, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon.db size={36} color={C.cyan} />{scene.store} · {scene.total}
          </div>
          {Array.from({ length: 34 }, (_, i) => {
            const inView = i >= first && i < first + scene.visible;
            return <div key={i} style={{ height: 12, marginBottom: 7, borderRadius: radius(4), background: inView && win > 0.5 ? C.cyan : line(0.12),
              boxShadow: inView && win > 0.5 ? glow(C.cyan, 10) : 'none' }} />;
          })}
          <div style={{ position: 'absolute', left: -14, right: -14, top: 52 + first * 19 - 6, height: scene.visible * 19 + 4, borderRadius: radius(10),
            border: `${stroke(3)}px solid ${C.cyan}`, opacity: win }} />
        </div>
        <div style={{ position: 'absolute', left: 560, top: 1060, opacity: win }}><Chip color={C.cyan} solid size={30}>{scene.label}</Chip></div>
        {scene.gauge && <Gauge x={560} y={1140} w={380} label={scene.gauge.label} value={f >= scene.gauge.at ? load : scene.gauge.from}
          color={(f >= scene.gauge.at ? load : scene.gauge.from) > 60 ? C.red : C.green} />}
        </BelowTitle>
      </div>
      {scene.teaser && f >= scene.teaser.at - 15 && <div style={{ position: 'absolute', left: 60, right: 140, top: 820, textAlign: 'center', opacity: teaser,
        transform: `scale(${0.85 + teaser * 0.15})` }}>
        {scene.teaser.emoji && <div style={{ fontSize: 120 }}>{scene.teaser.emoji}</div>}
        <div style={{ fontFamily: display, fontWeight: T.displayWeight, fontSize: 60, color: C.ink }}>{scene.teaser.text}</div>
      </div>}
    </AbsoluteFill>
  );
}

// ================================================================= CTA
export function CtaScene({ scene, brand }: { scene: { kicker?: string; line: string; lineAt?: number; followAt: number }; brand: string }) {
  const f = useCurrentFrame();
  const logo = usePop(0, 14);
  const line = usePop(scene.lineAt ?? 20, 12);
  const follow = usePop(scene.followAt, 10);
  const pulse = f >= scene.followAt ? 1 + Math.sin((f - scene.followAt) / 4) * 0.04 : 1;
  // Long channel names shrink to stay on one line (down to 56px) instead of wrapping into the Follow button.
  const brandSize = Math.round(Math.min(96, Math.max(56, 860 / Math.max(1, vectorTextAdvance(brand) * 1.15))));
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', top: 560, left: 60, right: 140, textAlign: 'center', opacity: logo, transform: `scale(${0.9 + logo * 0.1})` }}>
        {scene.kicker && <div style={{ fontFamily: mono, fontSize: 30, letterSpacing: 8, color: C.cyan }}>{scene.kicker}</div>}
        <div style={{ fontFamily: display, fontWeight: T.displayWeight, fontSize: brandSize, color: C.ink, letterSpacing: T.sketch ? 0 : -2, marginTop: 14, lineHeight: 1.05 }}>{brand}</div>
        <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 38, color: C.secondary, marginTop: 20, opacity: line }}>{scene.line}</div>
      </div>
      <div style={{ position: 'absolute', top: 1000, left: 60, right: 140, display: 'flex', justifyContent: 'center', opacity: follow }}>
        <div style={{ padding: '22px 60px', borderRadius: radius(50), background: C.cyan, color: C.onAccent, fontFamily: display, fontWeight: T.displayWeight, fontSize: 48,
          transform: `scale(${pulse})`, boxShadow: glow(C.cyan, 50, '88') }}>+ Follow</div>
      </div>
    </AbsoluteFill>
  );
}

