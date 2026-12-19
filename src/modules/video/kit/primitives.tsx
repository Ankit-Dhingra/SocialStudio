// Scene kit: reusable dark-grid tech primitives (nodes, states, routes, glowing packets, icons, chips).
// These are the first candidates for the reusable scene kit.
import React, { type CSSProperties, type ReactNode } from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { VideoDesignTokens as design } from '../design-system.js';
import { titleMetrics, titleTop } from '../../kit/title-metrics.js';
import { themeOf, themes, type Theme, type ThemePalette } from '../../kit/themes.js';

// ---------- theme ----------
// Every scene reads colours, fonts and line style from here. KitReel calls applyTheme before rendering its children;
// all frames of one reel get the same theme prop, so this stays deterministic (same pattern as registerLogos).
export const C: ThemePalette = { ...themes.dark.palette };
export let T: Theme = themes.dark;
export let sans = design.typography.fontFamilySans;
export let mono = design.typography.fontFamilyMono;
export let display = design.typography.fontFamilySans;

export function applyTheme(id: string | undefined) {
  T = themeOf(id);
  Object.assign(C, T.palette);
  sans = T.fonts.sans;
  mono = T.fonts.mono;
  display = T.fonts.display;
  Object.assign(stateColor, {
    idle: line(0.18), active: C.cyan, processing: C.purple, success: C.green, warning: C.amber, error: C.red, dim: line(0.08),
  });
}

/** Hairlines and idle borders (white on dark themes, ink on light ones). */
// Ink themes (Cartoon, Whiteboard) draw real lines (alpha ≥ 0.1) much darker; faint fills stay faint.
export const line = (a: number) => `rgba(${T.lineRgb},${T.sketch || T.glow === 'hard' ? (a >= 0.1 ? Math.min(1, a * 3) : a * 0.8) : a})`;
/** See-through panel over images and busy backgrounds. */
export const glass = (a: number) => `rgba(${T.glassRgb},${a})`;
/** Card or notification panel. */
export const panel = (a: number) => `rgba(${T.panelRgb},${a})`;
/** Drop shadow colour, weaker on light themes. */
export const shade = (a: number) => `rgba(${T.shadowRgb},${(a * T.shadowStrength).toFixed(3)})`;
/** A colour with alpha, for hex or rgb() colours. */
export const alpha = (color: string, a: number) => color.startsWith('#') && color.length === 7
  ? `${color}${Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0')}` : color;
/**
 * The "lit up" effect for an active element: a neon glow on Dark, a soft coloured shadow on Light,
 * an offset ink shadow on Cartoon, nothing on Whiteboard. `hex` is the optional alpha suffix used on Dark.
 */
export function glow(color: string, size: number, hex = '') {
  switch (T.glow) {
    case 'neon': return `0 0 ${size}px ${color}${hex}`;
    case 'soft': return `0 ${Math.round(size / 3)}px ${size}px ${alpha(color, 0.28)}`;
    case 'hard': return `${Math.max(3, Math.round(size / 8))}px ${Math.max(3, Math.round(size / 8))}px 0 ${C.ink}`;
    default: return '0 0 0 transparent';
  }
}
/** Box corner radius; Whiteboard boxes get uneven hand-drawn corners. */
export function radius(r: number): number | string {
  if (!T.sketch || r < 14) return r;
  return `${r * 9}px ${r * 0.8}px ${r * 8}px ${r * 0.7}px / ${r * 0.7}px ${r * 8}px ${r * 0.9}px ${r * 9}px`;
}
/** Glow for SVG shapes (filter: drop-shadow); only Dark and Light glow. */
export function dropGlow(color: string, size: number, hex = '') {
  if (T.glow === 'neon') return `drop-shadow(0 0 ${size}px ${color}${hex})`;
  if (T.glow === 'soft') return `drop-shadow(0 ${Math.round(size / 3)}px ${size}px ${alpha(color, 0.3)})`;
  if (T.glow === 'hard') return `drop-shadow(3px 3px 0 ${C.ink})`;
  return 'none';
}
/** Border width: thicker outlines on Cartoon and Whiteboard. */
export const stroke = (px = 2) => Math.round(px * T.stroke / 2);
export const ease = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.22, 0.61, 0.36, 1) } as const;
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** 0→1 spring that starts at local frame `at`. */
export function usePop(at: number, frames = 12) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - at, fps, durationInFrames: frames, config: { damping: 14, mass: 0.6 } });
}
export type State = 'idle' | 'active' | 'processing' | 'success' | 'warning' | 'error' | 'dim';
export const stateColor: Record<State, string> = {
  idle: line(0.18), active: C.cyan, processing: C.purple, success: C.green, warning: C.amber, error: C.red,
  dim: line(0.08),
};  // refreshed by applyTheme

// ---------- icons ----------
type IconProps = { size?: number; color?: string };
export const Icon = {
  server: ({ size = 48, color = C.ink }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={3}>
      <rect x="6" y="6" width="36" height="14" rx="3" /><rect x="6" y="28" width="36" height="14" rx="3" />
      <circle cx="13" cy="13" r="2" fill={color} /><circle cx="13" cy="35" r="2" fill={color} />
      <path d="M22 13h14M22 35h14" />
    </svg>),
  db: ({ size = 48, color = C.ink }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={3}>
      <ellipse cx="24" cy="10" rx="16" ry="6" /><path d="M8 10v28c0 3.3 7.2 6 16 6s16-2.7 16-6V10" /><path d="M8 24c0 3.3 7.2 6 16 6s16-2.7 16-6" />
    </svg>),
  phone: ({ size = 48, color = C.ink }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={3}>
      <rect x="13" y="4" width="22" height="40" rx="5" /><path d="M21 38h6" />
    </svg>),
  lock: ({ size = 48, color = C.ink }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={3.5}>
      <rect x="9" y="21" width="30" height="22" rx="4" /><path d="M15 21v-6a9 9 0 0 1 18 0v6" />
    </svg>),
  clock: ({ size = 48, color = C.ink }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={3.5}>
      <circle cx="24" cy="24" r="18" /><path d="M24 13v12l8 5" />
    </svg>),
  cpu: ({ size = 48, color = C.ink }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={3}>
      <rect x="12" y="12" width="24" height="24" rx="3" /><rect x="19" y="19" width="10" height="10" />
      <path d="M18 6v6M24 6v6M30 6v6M18 36v6M24 36v6M30 36v6M6 18h6M6 24h6M6 30h6M36 18h6M36 24h6M36 30h6" />
    </svg>),
  check: ({ size = 48, color = C.green }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 25l9 9 19-20" />
    </svg>),
  cross: ({ size = 48, color = C.red }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={5} strokeLinecap="round">
      <path d="M12 12l24 24M36 12L12 36" />
    </svg>),
  wifi: ({ size = 48, color = C.ink, off = false }: IconProps & { off?: boolean }) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={3.5} strokeLinecap="round">
      <path d="M6 18a26 26 0 0 1 36 0M12 25a17 17 0 0 1 24 0M18 32a8 8 0 0 1 12 0" /><circle cx="24" cy="38" r="2" fill={color} />
      {off && <path d="M8 8l32 32" stroke={C.red} />}
    </svg>),
  gear: ({ size = 48, color = C.ink, rotate = 0 }: IconProps & { rotate?: number }) => (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={3.5} style={{ transform: `rotate(${rotate}deg)` }}>
      <circle cx="24" cy="24" r="7" />
      <path d="M24 4v7M24 37v7M4 24h7M37 24h7M9.9 9.9l5 5M33.1 33.1l5 5M9.9 38.1l5-5M33.1 14.9l5-5" />
    </svg>),
};

/** Simplified WhatsApp mark (green speech bubble with handset). */
export function WhatsAppMark({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <path d="M50 6a44 44 0 1 1-22.6 81.8L8 94l6.4-18.6A44 44 0 0 1 50 6z" fill={C.whatsapp} />
      <path d="M50 14a36 36 0 1 1-18.6 66.8l-12 3.6 3.9-11.4A36 36 0 0 1 50 14z" fill="none" stroke="#fff" strokeWidth="5" />
      <path d="M37 31c2-2 5-2 6.4.4l4 7.6c1 2.1.3 4-1.1 5.2l-2.8 2.6c2.2 5 6 8.9 11 11.1l2.7-2.8c1.2-1.4 3.2-2 5.2-1l7.6 4c2.4 1.4 2.4 4.4.4 6.4l-3 3c-4.4 4.2-12.6 2.4-21.4-6.4S32.8 39.4 37 35z" fill="#fff" />
    </svg>
  );
}

// ---------- layout pieces ----------
/** Relative luminance of a #rrggbb colour (other formats count as mid-grey). */
function luminance(color: string) {
  const hex = /^#([0-9a-f]{6})/i.exec(color)?.[1];
  if (!hex) return 0.5;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Text colour for a solid fill: the theme's onAccent when it reads, otherwise white or near-black (e.g. a "white"-tone chip is dark ink in Cartoon). */
export function textOn(fill: string) {
  const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  if (contrast(C.onAccent, fill) >= 3) return C.onAccent;
  return luminance(fill) > 0.4 ? '#111111' : '#FFFFFF';
}

export function Chip({ children, color = C.cyan, style, solid = false, size = 30 }: {
  children: ReactNode; color?: string; style?: CSSProperties; solid?: boolean; size?: number;
}) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, padding: '8px 20px', borderRadius: radius(40),
      fontFamily: sans, fontWeight: 800, fontSize: size, whiteSpace: 'nowrap',
      background: solid ? color : glass(0.88), color: solid ? textOn(color) : color, border: `${stroke(2)}px solid ${color}`, ...style }}>
      {children}
    </div>
  );
}

/** Scene title, top of the safe area. Always visible so the scene reads on mute. */
// ---------- heading layout ----------
export { contentShift, designedTitleBottom, titleMetrics } from '../../kit/title-metrics.js';

export function SceneTitle({ at = 0, kicker, children, kickerColor = C.cyan, color, shadow }: {
  at?: number; kicker?: string; children: ReactNode; kickerColor?: string; color?: string; shadow?: string;
}) {
  const p = usePop(at, 14);
  const { fontSize } = typeof children === 'string' ? titleMetrics(children, kicker) : { fontSize: 56 };
  return (
    <div style={{ position: 'absolute', top: titleTop, left: 60, right: 140, opacity: p, transform: `translateY(${(1 - p) * 20}px)` }}>
      {kicker && <div style={{ fontFamily: mono, fontSize: 24, letterSpacing: 3, color: kickerColor, marginBottom: 8 }}>{kicker}</div>}
      <div style={{ fontFamily: display, fontWeight: T.displayWeight, fontSize, lineHeight: 1.05, color: color ?? C.ink, letterSpacing: T.sketch ? 0 : -0.5,
        textShadow: shadow }}>{children}</div>
    </div>
  );
}

/** Scene content below the heading, moved down when the heading is taller than the layout assumed. */
// Captions moved down to y=1520, so scene content sits 80px lower to stay centred between the title and the captions.
const contentDrop = 80;
/** Bottom of the free space under the heading, in BelowTitle coordinates (the captions start at 1400 on screen). */
export const contentBottom = 1400 - contentDrop - 90;
/**
 * How far to move a block down so a scene with few items sits in the free space (a little above centre) instead of
 * hugging the top with an empty lower half. A block that already fills its space gets 0, so full layouts are unchanged.
 */
export function fitOffset(height: number, designedTop: number, shift = 0) {
  const room = contentBottom - shift - designedTop;
  return Math.max(0, Math.round((room - height) * 0.4));
}

export function BelowTitle({ shift, children }: { shift: number; children: ReactNode }) {
  return <div style={{ position: 'absolute', inset: 0, transform: `translateY(${shift + contentDrop}px)` }}>{children}</div>;
}

export function Node({ x, y, w = 300, h = 150, icon, title, sub, state = 'idle', appear = 1, badge, children }: {
  x: number; y: number; w?: number; h?: number; icon?: ReactNode; title: ReactNode; sub?: ReactNode; state?: State;
  appear?: number; badge?: ReactNode; children?: ReactNode;
}) {
  const color = stateColor[state];
  const lit = state === 'idle' || state === 'dim' ? 'none' : `0 0 0 1px ${color}, ${glow(color, 38, '55')}`;
  const titleSize = typeof title === 'string' && title.length > 15 ? 27 : 31;
  const subSize = typeof sub === 'string' && sub.length > 16 ? 22 : 25;
  return (
    <div style={{ position: 'absolute', left: x - w / 2, top: y, width: w, minHeight: h, opacity: appear,
      transform: `translateY(-50%) scale(${0.9 + appear * 0.1})`, borderRadius: radius(26), boxSizing: 'border-box', padding: '14px 18px',
      background: `linear-gradient(160deg, ${C.elevated}, ${C.surface})`, border: `${stroke(2)}px solid ${color}`,
      boxShadow: `0 20px 44px ${shade(0.45)}${lit === 'none' ? '' : ', ' + lit}`,
      filter: state === 'dim' ? 'saturate(0.3) brightness(0.6)' : 'none', display: 'flex', alignItems: 'center', gap: 14 }}>
      {icon && <div style={{ flexShrink: 0, display: 'grid', placeItems: 'center' }}>{icon}</div>}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontFamily: sans, fontWeight: 800, fontSize: titleSize, color: C.ink, lineHeight: 1.08 }}>{title}</div>
        {sub && <div style={{ fontFamily: sans, fontWeight: 600, fontSize: subSize, color: state === 'idle' || state === 'dim' ? C.secondary : color, marginTop: 4, lineHeight: 1.12 }}>{sub}</div>}
        {children}
      </div>
      {/* Below the box, in the gap between rows, so it never covers the node's name or the heading. */}
      {badge && <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: 8, whiteSpace: 'nowrap' }}>{badge}</div>}
    </div>
  );
}

// ---------- routes and packets ----------
export type Pt = [number, number];
function lengths(points: Pt[]) {
  const seg = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  return { seg, total: seg.reduce((a, b) => a + b, 0) };
}
export function along(points: Pt[], t: number): Pt {
  const { seg, total } = lengths(points);
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const k = seg[i] ? Math.min(1, d / seg[i]) : 0;
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * k, points[i][1] + (points[i + 1][1] - points[i][1]) * k];
    }
    d -= seg[i];
  }
  return points[points.length - 1];
}

/** Dashed route. `active` makes dashes flow; `broken` shows a red cut in the middle. */
export function Route({ points, color = line(0.22), active = false, broken = false, appear = 1, width = 4 }: {
  points: Pt[]; color?: string; active?: boolean; broken?: boolean; appear?: number; width?: number;
}) {
  const frame = useCurrentFrame();
  const d =points.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ');
  const mid = along(points, 0.5);
  return (
    <svg style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }} width={1080} height={1920}>
      <path d={d} fill="none" stroke={broken ? C.red : color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray="14 12" strokeDashoffset={active ? -frame * 2.4 : 0}
        style={{ opacity: appear, filter: active ? dropGlow(color, 8, '') : 'none' }} />
      {broken && <g transform={`translate(${mid[0]} ${mid[1]})`}>
        <circle r="30" fill={C.canvas} stroke={C.red} strokeWidth="4" />
        <path d="M-12 -12L12 12M12 -12L-12 12" stroke={C.red} strokeWidth="6" strokeLinecap="round" />
      </g>}
    </svg>
  );
}

/** Glowing packet travelling a route between two local frames, with an optional label chip. */
export function Packet({ points, from, to, label, color = C.cyan, lock = false, hold = false, failAt }: {
  points: Pt[]; from: number; to: number; label?: ReactNode; color?: string; lock?: boolean; hold?: boolean; failAt?: number;
}) {
  const frame = useCurrentFrame();
  if (frame < from || (!hold && frame > to + 4)) return null;
  const stop = failAt ?? 1;
  const t = Math.min(stop, interpolate(frame, [from, to], [0, 1], ease));
  const failed = failAt !== undefined && t >= stop;
  const c = failed ? C.red : color;
  const [x, y] = along(points, t);
  const trail = [0.04, 0.08, 0.12].map(k => along(points, Math.max(0, t - k)));
  return (
    <>
      {trail.map(([tx, ty], i) => (
        <div key={i} style={{ position: 'absolute', left: tx - 7, top: ty - 7, width: 14, height: 14, borderRadius: radius(7),
          background: c, opacity: 0.35 - i * 0.1, filter: 'blur(2px)' }} />
      ))}
      <div style={{ position: 'absolute', left: x - 13, top: y - 13, width: 26, height: 26, borderRadius: radius(13), background: c,
        boxShadow: `${glow(c, 18)}, ${glow(c, 42)}` }} />
      {/* The label fades before arrival so it never lands on the destination box. */}
      {label && <div style={{ position: 'absolute', left: x, top: y - 62, transform: 'translateX(-50%)', whiteSpace: 'nowrap',
        opacity: failed ? 1 : interpolate(t, [0.6, 0.85], [1, 0], clamp) }}>
        <Chip color={c} size={26}>{lock && <Icon.lock size={24} color={c} />}{label}</Chip>
      </div>}
    </>
  );
}

export function Cylinder({ x, y, w = 260, h = 230, title, count, state = 'idle', appear = 1, badge }: {
  x: number; y: number; w?: number; h?: number; title: ReactNode; count?: ReactNode; state?: State; appear?: number; badge?: ReactNode;
}) {
  const color = stateColor[state];
  const ry = 26;
  return (
    <div style={{ position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h, opacity: appear,
      transform: `scale(${0.9 + appear * 0.1})` }}>
      <svg width={w} height={h} style={{ position: 'absolute', inset: 0, overflow: 'visible',
        filter: state === 'idle' ? 'none' : dropGlow(color, 18, '66') }}>
        <path d={`M2 ${ry} V${h - ry} A${w / 2 - 2} ${ry} 0 0 0 ${w - 2} ${h - ry} V${ry}`} fill={C.surface} stroke={color} strokeWidth="3" />
        <ellipse cx={w / 2} cy={ry} rx={w / 2 - 2} ry={ry - 2} fill={C.cap} stroke={color} strokeWidth="3" />
        {[0.45, 0.7].map(k => <path key={k} d={`M2 ${h * k} A${w / 2 - 2} ${ry} 0 0 0 ${w - 2} ${h * k}`} fill="none" stroke={color} strokeOpacity="0.45" strokeWidth="2" />)}
      </svg>
      <div style={{ position: 'absolute', left: 0, right: 0, top: ry * 2 + 6, padding: '0 18px', boxSizing: 'border-box', textAlign: 'center', fontFamily: sans }}>
        <div style={{ fontWeight: 800, fontSize: typeof title === 'string' && title.length > 14 ? 23 : typeof title === 'string' && title.length > 11 ? 25 : 28, lineHeight: 1.12, color: C.ink, overflowWrap: 'break-word' }}>{title}</div>
        {count !== undefined && <div style={{ fontFamily: mono, fontWeight: 800, fontSize: 40, color: state === 'idle' ? C.cyan : color, marginTop: 8 }}>{count}</div>}
      </div>
      {badge && <div style={{ position: 'absolute', top: -26, right: -30 }}>{badge}</div>}
    </div>
  );
}

export function Gauge({ x, y, w = 340, label, value, color }: { x: number; y: number; w?: number; label: string; value: number; color: string }) {
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, fontFamily: sans }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 30, color: C.ink }}>
        <span>{label}</span><span style={{ fontFamily: mono, color }}>{Math.round(value)}%</span>
      </div>
      <div style={{ marginTop: 10, height: 26, borderRadius: radius(13), background: line(0.08), overflow: 'hidden' }}>
        <div style={{ width: `${value}%`, height: '100%', borderRadius: radius(13), background: color, boxShadow: glow(color, 20) }} />
      </div>
    </div>
  );
}

export function Avatar({ name, hue, size = 64 }: { name: string; hue: number; size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: size / 2, background: `hsl(${hue} 55% 42%)`, flexShrink: 0,
      display: 'grid', placeItems: 'center', fontFamily: sans, fontWeight: 800, fontSize: size * 0.42, color: '#fff' }}>{name[0]}</div>
  );
}
