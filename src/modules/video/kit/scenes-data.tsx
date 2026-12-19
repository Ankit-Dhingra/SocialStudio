// Scene kit: genre scenes for numbers, time and anatomy (chart, compare, stat, timeline, diagram).
// They work for any genre (finance growth, science parts, history dates, big facts) and read every colour from the theme.
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import {
  BelowTitle, C, Chip, fitOffset, SceneTitle, T, alpha, clamp, contentShift, display, ease, glow, line, mono, radius, sans, shade, stroke, usePop,
} from './primitives.js';
import { IconByName, Logo, toneColor } from './scenes.js';

type Tone = 'cyan' | 'purple' | 'green' | 'amber' | 'red' | 'white';
type Title = { kicker?: string; text: string; tone?: Tone; at?: number };
const KitTitle = ({ title }: { title: Title }) => (
  <SceneTitle at={title.at ?? 0} kicker={title.kicker} kickerColor={toneColor(title.tone)}>{title.text}</SceneTitle>
);
function NoteAt({ note, top }: { note?: { text: string; tone: Tone; at: number }; top: number }) {
  const shown = usePop(note?.at ?? 9e9, 12);
  if (!note) return null;
  return <div style={{ position: 'absolute', left: 60, right: 140, top, display: 'flex', justifyContent: 'center', opacity: shown,
    transform: `scale(${0.85 + shown * 0.15})` }}><Chip color={toneColor(note.tone)} solid size={32}>{note.text}</Chip></div>;
}
const card = (color: string, lit: boolean): React.CSSProperties => ({
  background: `linear-gradient(160deg, ${C.elevated}, ${C.surface})`, border: `${stroke(2)}px solid ${lit ? color : line(0.14)}`,
  boxShadow: lit ? `0 18px 40px ${shade(0.4)}, ${glow(color, 30, '44')}` : `0 18px 40px ${shade(0.4)}`, boxSizing: 'border-box',
});
/** 1234567 → "12,34,567"; decimals kept short. */
const amount = (value: number, decimals = 0) => value.toLocaleString('en-IN', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });

// ================================================================= CHART
export type ChartProps = {
  title: Title; type: 'line' | 'bar'; unit?: string; suffix?: string; labels: string[];
  series: Array<{ label: string; tone: Tone; values: number[] }>; at: number; until?: number;
  marks?: Array<{ index: number; series?: number; text: string; tone?: Tone; at: number }>; note?: { text: string; tone: Tone; at: number };
};
export function ChartScene({ scene }: { scene: ChartProps }) {
  const f = useCurrentFrame();
  const box = { left: 170, right: 960, top: 640, bottom: 1170 };
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const all = scene.series.flatMap(s => s.values);
  const low = Math.min(0, ...all);
  // Round axis steps (1, 2, 2.5, 5 × 10ⁿ) so tick labels read ₹10, ₹20, ₹30 lakh, not ₹13, ₹25, ₹38.
  const rawStep = (Math.max(...all) - low) / 4 || 1;
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map(k => k * power).find(k => k >= rawStep)!;
  const high = low + step * Math.max(4, Math.ceil((Math.max(...all) * 1.06 - low) / step));
  const y = (v: number) => box.bottom - ((v - low) / (high - low)) * height;
  const n = scene.labels.length;
  const x = (i: number) => box.left + (n === 1 ? width / 2 : (i / (n - 1)) * width);
  const end = scene.until ?? scene.at + 45;
  const p = interpolate(f, [scene.at, Math.max(scene.at + 10, end)], [0, 1], ease);
  const fmt = (v: number) => `${scene.unit ?? ''}${amount(v, Math.abs(v) < 10 && v % 1 ? 1 : 0)}${scene.suffix ?? ''}`;
  const appear = usePop(0, 14);
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, k) => low + k * step);
  return (
    <AbsoluteFill>
      <KitTitle title={scene.title} />
      <BelowTitle shift={contentShift([scene.title])}>
        {scene.series.length > 1 && <div style={{ position: 'absolute', left: box.left, top: 560, display: 'flex', gap: 28, fontFamily: sans, fontWeight: 800, fontSize: 28 }}>
          {scene.series.map(s => <span key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 10, color: C.ink }}>
            <span style={{ width: 22, height: 22, borderRadius: radius(6), background: toneColor(s.tone) }} />{s.label}</span>)}
        </div>}
        <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, overflow: 'visible', opacity: appear }}>
          {ticks.map((t, i) => <g key={i}>
            <line x1={box.left} x2={box.right} y1={y(t)} y2={y(t)} stroke={line(i === 0 ? 0.3 : 0.1)} strokeWidth={i === 0 ? stroke(3) : 2}
              strokeDasharray={i === 0 ? undefined : '6 10'} />
            <text x={box.left - 16} y={y(t) + 9} textAnchor="end" fontFamily={mono} fontSize={24} fill={C.secondary}>{fmt(t)}</text>
          </g>)}
          {scene.labels.map((label, i) => <text key={i} x={scene.type === 'bar' ? box.left + (i + 0.5) * width / n : x(i)} y={box.bottom + 44} textAnchor="middle"
            fontFamily={sans} fontWeight={700} fontSize={26} fill={C.secondary}>{label}</text>)}
          {scene.type === 'line' ? scene.series.map((s, k) => {
            const color = toneColor(s.tone);
            const points = s.values.map((v, i) => [x(i), y(v)] as const);
            const d = points.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py}`).join(' ');
            const head = p * (points.length - 1);
            const i0 = Math.floor(head);
            const i1 = Math.min(points.length - 1, i0 + 1);
            const hx = points[i0][0] + (points[i1][0] - points[i0][0]) * (head - i0);
            const hy = points[i0][1] + (points[i1][1] - points[i0][1]) * (head - i0);
            const value = s.values[i0] + (s.values[i1] - s.values[i0]) * (head - i0);
            return <g key={k}>
              <clipPath id={`chart-reveal-${k}`}><rect x={0} y={0} width={hx} height={1920} /></clipPath>
              <path d={`${d} L${points.at(-1)![0]} ${box.bottom} L${points[0][0]} ${box.bottom} Z`} fill={alpha(color, T.glow === 'neon' ? 0.16 : 0.22)} clipPath={`url(#chart-reveal-${k})`} />
              <path d={d} fill="none" stroke={color} strokeWidth={stroke(7)} strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#chart-reveal-${k})`}
                style={{ filter: T.glow === 'neon' ? `drop-shadow(0 0 10px ${color})` : undefined }} />
              {f >= scene.at && <>
                <circle cx={hx} cy={hy} r={14} fill={color} stroke={T.glow === 'hard' || T.sketch ? C.ink : C.canvas} strokeWidth={4} />
                <g transform={`translate(${Math.min(box.right - 90, Math.max(box.left + 90, hx))} ${hy - 44})`}>
                  <rect x={-95} y={-32} width={190} height={50} rx={T.sketch ? 8 : 25} fill={color} stroke={T.glow === 'hard' ? C.ink : 'none'} strokeWidth={3} />
                  <text x={0} y={2} textAnchor="middle" fontFamily={mono} fontWeight={800} fontSize={26} fill={C.onAccent}>{fmt(value)}</text>
                </g>
              </>}
            </g>;
          }) : scene.labels.map((_, i) => {
            const slot = width / n;
            const barW = Math.min(110, slot * 0.7 / scene.series.length);
            const grow = interpolate(p * n - i, [0, 1], [0, 1], clamp);
            return scene.series.map((s, k) => {
              const color = toneColor(s.tone);
              const v = s.values[i] ?? 0;
              const top = y(low + (v - low) * grow);
              const left = box.left + slot * i + (slot - barW * scene.series.length) / 2 + k * barW;
              return <g key={`${i}-${k}`}>
                <rect x={left + 4} y={top} width={barW - 8} height={Math.max(0, y(low) - top)} rx={T.sketch ? 4 : 10} fill={color}
                  stroke={T.glow === 'hard' || T.sketch ? C.ink : 'none'} strokeWidth={stroke(3)} />
                {grow > 0.95 && <text x={left + barW / 2} y={top - 14} textAnchor="middle" fontFamily={mono} fontWeight={800} fontSize={24} fill={C.ink}>{fmt(v)}</text>}
              </g>;
            });
          })}
        </svg>
        {scene.marks?.map((mark, i) => <ChartMark key={i} mark={mark} at={[scene.type === 'bar' ? box.left + (mark.index + 0.5) * width / n : x(mark.index),
          y(scene.series[mark.series ?? 0]?.values[mark.index] ?? 0)]} />)}
        <NoteAt note={scene.note} top={1250} />
      </BelowTitle>
    </AbsoluteFill>
  );
}
function ChartMark({ mark, at }: { mark: NonNullable<ChartProps['marks']>[number]; at: [number, number] }) {
  const shown = usePop(mark.at, 12);
  const color = toneColor(mark.tone, C.amber);
  const left = Math.min(1080 - 60 - 300, Math.max(60, at[0] - 150));
  return <>
    <div style={{ position: 'absolute', left: at[0] - 30, top: at[1] - 30, width: 60, height: 60, borderRadius: 30, border: `${stroke(4)}px solid ${color}`,
      opacity: shown, transform: `scale(${0.5 + shown * 0.5})` }} />
    <div style={{ position: 'absolute', left, width: 300, top: at[1] - 150, display: 'flex', justifyContent: at[0] > 760 ? 'flex-end' : at[0] < 320 ? 'flex-start' : 'center', opacity: shown }}>
      <Chip color={color} solid size={26}>{mark.text}</Chip>
    </div>
  </>;
}

// ================================================================= COMPARE
type Side = { label: string; value: string; sub?: string; amount?: number; icon?: string; logo?: string; tone: Tone; at: number };
export type CompareProps = { title: Title; left: Side; right: Side; verdict?: { text: string; tone: Tone; at: number } };
export function CompareScene({ scene }: { scene: CompareProps }) {
  const both = scene.left.amount !== undefined && scene.right.amount !== undefined;
  const max = both ? Math.max(scene.left.amount!, scene.right.amount!, 1) : 1;
  const vs = usePop(Math.min(scene.left.at, scene.right.at) + 6, 12);
  // The verdict sits under the cards (it used to be pinned near the captions, leaving a gap).
  const cardHeight = both ? 660 : 440;
  const verdictTop = 560 + cardHeight + 70;
  const shift = contentShift([scene.title]);
  return (
    <AbsoluteFill>
      <KitTitle title={scene.title} />
      <BelowTitle shift={shift + fitOffset(cardHeight + (scene.verdict ? 140 : 0), 560, shift)}>
        <CompareCard side={scene.left} x={60} share={both ? scene.left.amount! / max : undefined} />
        <CompareCard side={scene.right} x={560} share={both ? scene.right.amount! / max : undefined} />
        <div style={{ position: 'absolute', left: 540 - 46, top: 660, width: 92, height: 92, borderRadius: 46, display: 'grid', placeItems: 'center',
          background: C.canvas, border: `${stroke(3)}px solid ${line(0.3)}`, fontFamily: display, fontWeight: T.displayWeight, fontSize: 34, color: C.ink,
          opacity: vs, transform: `scale(${vs})`, zIndex: 2 }}>VS</div>
        <NoteAt note={scene.verdict} top={verdictTop} />
      </BelowTitle>
    </AbsoluteFill>
  );
}
function CompareCard({ side, x, share }: { side: Side; x: number; share?: number }) {
  const f = useCurrentFrame();
  const shown = usePop(side.at, 14);
  const color = toneColor(side.tone);
  const grow = interpolate(f, [side.at + 6, side.at + 30], [0, 1], ease);
  const visual = (side.logo ? Logo({ name: side.logo, size: 96 }) : null) ?? <IconByName name={side.icon ?? 'circle-dot'} size={88} color={color} />;
  return (
    <div style={{ position: 'absolute', left: x, top: 560, width: 460, height: share === undefined ? 440 : 660, borderRadius: radius(30), padding: '34px 30px',
      ...card(color, shown > 0.5), opacity: shown, transform: `translateY(${(1 - shown) * 40}px)`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14,
      textAlign: 'center' }}>
      {visual}
      <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 34, color: C.ink, lineHeight: 1.1 }}>{side.label}</div>
      <div style={{ fontFamily: display, fontWeight: T.displayWeight, fontSize: side.value.length > 9 ? 56 : 72, color, lineHeight: 1 }}>{side.value}</div>
      {side.sub && <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 26, color: C.secondary }}>{side.sub}</div>}
      {share !== undefined && <div style={{ marginTop: 'auto', width: 120, height: 200, borderRadius: radius(16), background: line(0.06), position: 'relative', overflow: 'hidden',
        border: `${stroke(2)}px solid ${line(0.12)}` }}>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${share * grow * 100}%`, background: color }} />
      </div>}
    </div>
  );
}

// ================================================================= STAT
export type StatProps = { kicker?: string; value: number; decimals?: number; prefix?: string; suffix?: string; label: string; icon?: string; tone?: Tone;
  at: number; until?: number; context?: Array<{ text: string; tone?: Tone; at: number }> };
export function StatScene({ scene }: { scene: StatProps }) {
  const f = useCurrentFrame();
  const color = toneColor(scene.tone, C.cyan);
  const shown = usePop(scene.at, 14);
  const value = interpolate(f, [scene.at, scene.until ?? scene.at + 40], [0, scene.value], ease);
  const text = `${scene.prefix ?? ''}${amount(value, scene.decimals ?? 0)}${scene.suffix ?? ''}`;
  const size = text.length > 10 ? 120 : text.length > 7 ? 150 : 190;
  const done = f >= (scene.until ?? scene.at + 40);
  return (
    <AbsoluteFill>
      {scene.kicker && <div style={{ position: 'absolute', top: 440, left: 60, right: 140, textAlign: 'center', fontFamily: mono, fontSize: 30, letterSpacing: 6, color }}>{scene.kicker}</div>}
      {scene.icon && <div style={{ position: 'absolute', top: 520, left: 60, right: 140, display: 'flex', justifyContent: 'center', opacity: shown }}>
        <IconByName name={scene.icon} size={110} color={color} /></div>}
      <div style={{ position: 'absolute', top: scene.icon ? 660 : 600, left: 40, right: 120, textAlign: 'center', fontFamily: display, fontWeight: T.displayWeight,
        fontSize: size, lineHeight: 1, color, opacity: shown, transform: `scale(${0.8 + shown * 0.2 + (done ? 0 : 0.02 * Math.sin(f / 2))})`,
        textShadow: T.glow === 'neon' ? `0 0 40px ${alpha(color, 0.6)}` : T.glow === 'hard' ? `6px 6px 0 ${C.ink}` : 'none', letterSpacing: T.sketch ? 0 : -3 }}>{text}</div>
      <div style={{ position: 'absolute', top: (scene.icon ? 660 : 600) + size + 30, left: 60, right: 140, textAlign: 'center', fontFamily: sans, fontWeight: 800,
        fontSize: 46, color: C.ink, opacity: shown, lineHeight: 1.15 }}>{scene.label}</div>
      <div style={{ position: 'absolute', top: (scene.icon ? 660 : 600) + size + 150, left: 60, right: 140, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        {scene.context?.map((item, i) => <ContextLine key={i} item={item} />)}
      </div>
    </AbsoluteFill>
  );
}
function ContextLine({ item }: { item: { text: string; tone?: Tone; at: number } }) {
  const shown = usePop(item.at, 12);
  return <div style={{ opacity: shown, transform: `translateY(${(1 - shown) * 20}px)` }}><Chip color={toneColor(item.tone, C.secondary)} size={30}>{item.text}</Chip></div>;
}

// ================================================================= TIMELINE
export type TimelineProps = { title: Title; items: Array<{ when: string; text: string; sub?: string; icon?: string; tone: Tone; at: number }> };
export function TimelineScene({ scene }: { scene: TimelineProps }) {
  const f = useCurrentFrame();
  const top = 560;
  // Points keep an even, readable spacing; a short timeline is compact and centred instead of stretched over the screen.
  const gap = Math.min(300, 720 / Math.max(1, scene.items.length - 1));
  const span = gap * (scene.items.length - 1);
  const shift = contentShift([scene.title]);
  const reached = scene.items.filter(item => f >= item.at).length;
  const lineTo = reached ? Math.min(span, interpolate(f, [scene.items[reached - 1].at, scene.items[reached - 1].at + 12], [(reached - 2) * gap, (reached - 1) * gap], ease)) : 0;
  return (
    <AbsoluteFill>
      <KitTitle title={scene.title} />
      <BelowTitle shift={shift + fitOffset(span + 112, top - 52, shift)}>
        <div style={{ position: 'absolute', left: 168, top, width: stroke(6), height: span, borderRadius: 4, background: line(0.12) }} />
        <div style={{ position: 'absolute', left: 168, top, width: stroke(6), height: Math.max(0, lineTo), borderRadius: 4,
          background: `linear-gradient(${C.cyan}, ${toneColor(scene.items[Math.max(0, reached - 1)]?.tone)})`, boxShadow: glow(C.cyan, 14) }} />
        {scene.items.map((item, i) => <TimelineItem key={i} item={item} y={top + i * gap} current={i === reached - 1} />)}
      </BelowTitle>
    </AbsoluteFill>
  );
}
function TimelineItem({ item, y, current }: { item: TimelineProps['items'][number]; y: number; current: boolean }) {
  const shown = usePop(item.at, 14);
  const color = toneColor(item.tone);
  return <>
    <div style={{ position: 'absolute', left: 171 - 44, top: y - 44, width: 88, height: 88, borderRadius: 44, display: 'grid', placeItems: 'center',
      background: shown > 0.5 ? color : C.surface, border: `${stroke(3)}px solid ${shown > 0.5 ? color : line(0.2)}`,
      boxShadow: current ? glow(color, 30, '88') : 'none', transform: `scale(${0.7 + shown * 0.3})` }}>
      <IconByName name={item.icon ?? 'calendar'} size={44} color={shown > 0.5 ? C.onAccent : C.secondary} />
    </div>
    <div style={{ position: 'absolute', left: 250, right: 120, top: y - 52, opacity: 0.25 + shown * 0.75, transform: `translateX(${(1 - shown) * 30}px)` }}>
      <div style={{ fontFamily: mono, fontWeight: 800, fontSize: 34, color }}>{item.when}</div>
      <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 38, color: C.ink, lineHeight: 1.1 }}>{item.text}</div>
      {item.sub && <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 28, color: C.secondary, marginTop: 4 }}>{item.sub}</div>}
    </div>
  </>;
}

// ================================================================= DIAGRAM
export type DiagramProps = { title: Title; center: { label: string; sub?: string; icon?: string; logo?: string; tone?: Tone; at?: number };
  parts: Array<{ label: string; sub?: string; icon?: string; tone: Tone; at: number }>; note?: { text: string; tone: Tone; at: number } };
export function DiagramScene({ scene }: { scene: DiagramProps }) {
  const cx = 540;
  // Slightly lifted center and tighter orbit keep wrapped bottom part boxes clear of the fixed bottom note (y=1350).
  const cy = 840;
  const color = toneColor(scene.center.tone, C.cyan);
  const shown = usePop(scene.center.at ?? 0, 14);
  const visual = (scene.center.logo ? Logo({ name: scene.center.logo, size: 120 }) : null) ?? <IconByName name={scene.center.icon ?? 'circle-dot'} size={120} color={color} />;
  const places = scene.parts.map((_, i) => {
    const angle = (-90 + (i * 360) / scene.parts.length) * Math.PI / 180;
    return [cx + Math.cos(angle) * 305, cy + Math.sin(angle) * 305] as const;
  });
  return (
    <AbsoluteFill>
      <KitTitle title={scene.title} />
      <BelowTitle shift={contentShift([scene.title])}>
        <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
          {scene.parts.map((part, i) => <DiagramLink key={i} from={[cx, cy]} to={places[i]} at={part.at} color={toneColor(part.tone)} />)}
        </svg>
        <div style={{ position: 'absolute', left: cx - 130, top: cy - 130, width: 260, height: 260, borderRadius: T.sketch ? radius(40) : 130, display: 'grid', placeItems: 'center',
          ...card(color, true), opacity: shown, transform: `scale(${0.85 + shown * 0.15})` }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center' }}>
            {visual}
            <div style={{ fontFamily: sans, fontWeight: 900, fontSize: 30, color: C.ink, maxWidth: 220, lineHeight: 1.05 }}>{scene.center.label}</div>
          </div>
        </div>
        {scene.center.sub && <div style={{ position: 'absolute', left: cx - 200, width: 400, top: cy + 140, textAlign: 'center', fontFamily: sans, fontWeight: 700, fontSize: 26,
          color: C.secondary, opacity: shown }}>{scene.center.sub}</div>}
        {scene.parts.map((part, i) => <DiagramPart key={i} part={part} at={places[i]} />)}
      </BelowTitle>
      {/* Keep bottom note in fixed safe band above captions (y=1520), never pushed down by title shift. */}
      <NoteAt note={scene.note} top={1350} />
    </AbsoluteFill>
  );
}
function DiagramLink({ from, to, at, color }: { from: readonly [number, number]; to: readonly [number, number]; at: number; color: string }) {
  const f = useCurrentFrame();
  const p = interpolate(f, [at - 4, at + 10], [0, 1], ease);
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  const start = [from[0] + dx / length * 135, from[1] + dy / length * 135];
  return <line x1={start[0]} y1={start[1]} x2={start[0] + (to[0] - start[0]) * p} y2={start[1] + (to[1] - start[1]) * p}
    stroke={p > 0 ? color : 'none'} strokeWidth={stroke(4)} strokeDasharray={T.sketch ? undefined : '12 10'} strokeLinecap="round" />;
}
function DiagramPart({ part, at }: { part: DiagramProps['parts'][number]; at: readonly [number, number] }) {
  const shown = usePop(part.at, 12);
  const color = toneColor(part.tone);
  const w = 290;
  const left = Math.min(1080 - 50 - w, Math.max(50, at[0] - w / 2));
  return (
    <div style={{ position: 'absolute', left, top: at[1], width: w, minHeight: 124, borderRadius: radius(24), padding: '14px 18px', ...card(color, shown > 0.5),
      opacity: shown, transform: `translateY(-50%) scale(${0.8 + shown * 0.2})`, display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{ flexShrink: 0 }}><IconByName name={part.icon ?? 'circle-dot'} size={52} color={color} /></div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontFamily: sans, fontWeight: 800, fontSize: 30, color: C.ink, lineHeight: 1.1 }}>{part.label}</div>
        {part.sub && <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 23, color: C.secondary, marginTop: 4, lineHeight: 1.15 }}>{part.sub}</div>}
      </div>
    </div>
  );
}

// ================================================================= LIST (ranked / top-N / checklist)
export type ListProps = {
  title: Title; numbered?: boolean;
  items: Array<{ label: string; sub?: string; value?: string; icon?: string; logo?: string; tone: Tone; at: number; highlightAt?: number }>;
  note?: { text: string; tone: Tone; at: number };
};
export function ListScene({ scene }: { scene: ListProps }) {
  const f = useCurrentFrame();
  const compact = scene.items.length >= 5;
  const rowH = compact ? 104 : 126;
  const gap = compact ? 16 : 22;
  const totalH = scene.items.length * rowH + (scene.items.length - 1) * gap;
  const shift = contentShift([scene.title]);
  return (
    <AbsoluteFill>
      <KitTitle title={scene.title} />
      <BelowTitle shift={shift + fitOffset(totalH, 500, shift)}>
        <div style={{ position: 'absolute', left: 60, right: 80, top: 500, display: 'flex', flexDirection: 'column', gap }}>
          {scene.items.map((item, i) => {
            const on = usePop(item.at, 12);
            const lit = item.highlightAt !== undefined && f >= item.highlightAt;
            const color = toneColor(item.tone);
            const badge = item.logo ? Logo({ name: item.logo, size: compact ? 48 : 56 }) : null;
            return (
              <div key={item.label + i} style={{ minHeight: rowH, display: 'flex', alignItems: 'center', gap: 18, padding: compact ? '12px 20px' : '16px 24px',
                borderRadius: radius(22), ...card(color, lit || on > 0.5), opacity: 0.22 + on * 0.78,
                transform: `translateX(${(1 - on) * 32}px) scale(${lit ? 1.02 : 1})` }}>
                <div style={{ width: compact ? 52 : 62, height: compact ? 52 : 62, flexShrink: 0, borderRadius: radius(16), display: 'grid', placeItems: 'center',
                  background: scene.numbered ? color : alpha(color, 0.16), fontFamily: mono, fontWeight: 900, fontSize: compact ? 28 : 32,
                  color: scene.numbered ? C.onAccent : color }}>
                  {badge ?? (scene.numbered ? String(i + 1) : <IconByName name={item.icon ?? 'circle-check'} size={compact ? 30 : 36} color={color} />)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: sans, fontWeight: 800, fontSize: compact ? (item.label.length > 28 ? 27 : 30) : (item.label.length > 28 ? 30 : 34), color: C.ink, lineHeight: 1.1 }}>{item.label}</div>
                  {item.sub && <div style={{ fontFamily: sans, fontWeight: 600, fontSize: compact ? 23 : 26, color: C.secondary, marginTop: 4 }}>{item.sub}</div>}
                </div>
                {item.value && <div style={{ flexShrink: 0 }}><Chip color={color} solid={lit} size={compact ? 24 : 28}>{item.value}</Chip></div>}
              </div>
            );
          })}
        </div>
      </BelowTitle>
      {scene.note && f >= scene.note.at && (
        <div style={{ position: 'absolute', left: 60, right: 60, top: 1350, display: 'flex', justifyContent: 'center' }}>
          <Chip color={toneColor(scene.note.tone)} solid size={30}>{scene.note.text}</Chip>
        </div>
      )}
    </AbsoluteFill>
  );
}

// ================================================================= CALC (step-by-step math / logic)
export type CalcProps = {
  title: Title;
  steps: Array<{ op?: '+' | '-' | '×' | '÷' | '→'; label: string; value: string; sub?: string; icon?: string; tone?: Tone; at: number }>;
  result: { label: string; value: string; sub?: string; tone: Tone; at: number };
  note?: { text: string; tone: Tone; at: number };
};
export function CalcScene({ scene }: { scene: CalcProps }) {
  const f = useCurrentFrame();
  const compact = scene.steps.length >= 4;
  const estH = scene.steps.length * (compact ? 112 : 128) + 170;
  const shift = contentShift([scene.title]);
  const resOn = usePop(scene.result.at, 14);
  const resColor = toneColor(scene.result.tone);
  return (
    <AbsoluteFill>
      <KitTitle title={scene.title} />
      <BelowTitle shift={shift + fitOffset(estH, 490, shift)}>
        <div style={{ position: 'absolute', left: 70, right: 90, top: 490, display: 'flex', flexDirection: 'column', gap: compact ? 12 : 16 }}>
          {scene.steps.map((step, i) => {
            const on = usePop(step.at, 12);
            const color = toneColor(step.tone, C.cyan);
            return (
              <div key={step.label + i} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: compact ? '14px 22px' : '18px 26px',
                borderRadius: radius(22), ...card(color, on > 0.5), opacity: 0.2 + on * 0.8, transform: `translateY(${(1 - on) * 20}px)` }}>
                {step.op ? (
                  <div style={{ width: 46, height: 46, flexShrink: 0, borderRadius: 23, display: 'grid', placeItems: 'center',
                    background: alpha(color, 0.18), border: `${stroke(2)}px solid ${color}`, fontFamily: mono, fontWeight: 900, fontSize: 30, color }}>{step.op}</div>
                ) : (
                  <div style={{ width: 46, height: 46, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
                    <IconByName name={step.icon ?? 'circle-dot'} size={34} color={color} />
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: sans, fontWeight: 800, fontSize: compact ? 28 : 32, color: C.ink, lineHeight: 1.1 }}>{step.label}</div>
                  {step.sub && <div style={{ fontFamily: sans, fontWeight: 600, fontSize: compact ? 22 : 24, color: C.secondary, marginTop: 3 }}>{step.sub}</div>}
                </div>
                <div style={{ fontFamily: mono, fontWeight: 900, fontSize: compact ? 32 : 36, color, flexShrink: 0 }}>{step.value}</div>
              </div>
            );
          })}
          <div style={{ height: stroke(4), borderRadius: 2, background: line(0.22), margin: '6px 12px', opacity: resOn }} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, padding: '20px 28px', borderRadius: radius(26),
            ...card(resColor, true), background: alpha(resColor, 0.14), border: `${stroke(3)}px solid ${resColor}`, boxShadow: glow(resColor, 36, '55'),
            opacity: resOn, transform: `scale(${0.92 + resOn * 0.08})` }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: mono, fontWeight: 800, fontSize: 22, letterSpacing: 1.5, color: resColor }}>= {scene.result.label.toUpperCase()}</div>
              {scene.result.sub && <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 24, color: C.secondary, marginTop: 4 }}>{scene.result.sub}</div>}
            </div>
            <div style={{ fontFamily: mono, fontWeight: 900, fontSize: 48, color: C.ink, flexShrink: 0 }}>{scene.result.value}</div>
          </div>
        </div>
      </BelowTitle>
      {scene.note && f >= scene.note.at && (
        <div style={{ position: 'absolute', left: 60, right: 60, top: 1350, display: 'flex', justifyContent: 'center' }}>
          <Chip color={toneColor(scene.note.tone)} solid size={30}>{scene.note.text}</Chip>
        </div>
      )}
    </AbsoluteFill>
  );
}
