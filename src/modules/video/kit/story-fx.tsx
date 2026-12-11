// Moving atmosphere over story images (motion comic): steam, rain, snow, dust, sparkle, fireflies.
// Every particle is seeded, so a frame always renders the same (stills and the final render match).
import React from 'react';
import { AbsoluteFill, random, useCurrentFrame } from 'remotion';

export type StoryEffect = 'steam' | 'rain' | 'snow' | 'dust' | 'sparkle' | 'fireflies';
const W = 1080;
const H = 1920;
const r = (seed: string) => random(seed);

export function StoryFx({ effects, focus }: { effects: StoryEffect[]; focus: { x: number; y: number } }) {
  return <>{effects.map(effect => <Effect key={effect} effect={effect} focus={focus} />)}</>;
}

function Effect({ effect, focus }: { effect: StoryEffect; focus: { x: number; y: number } }) {
  const f = useCurrentFrame();
  switch (effect) {
    case 'steam': {
      // Soft puffs rising from just below the focus prop (a cup, a pot, a plate), growing and fading.
      const originX = focus.x * W;
      const originY = Math.min(H * 0.8, focus.y * H + 140);
      return <AbsoluteFill style={{ pointerEvents: 'none' }}>
        {Array.from({ length: 9 }, (_, i) => {
          const life = 75;
          const t = ((f + i * (life / 9)) % life) / life;
          const sway = Math.sin((f + i * 20) / 14) * 26 * t;
          const size = 60 + t * 170;
          return <div key={i} style={{ position: 'absolute', left: originX + (r(`steam-x${i}`) - 0.5) * 120 + sway - size / 2, top: originY - t * 420 - size / 2,
            width: size, height: size, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.5), rgba(255,255,255,0) 70%)',
            opacity: Math.sin(t * Math.PI) * 0.55, filter: 'blur(6px)' }} />;
        })}
      </AbsoluteFill>;
    }
    case 'rain':
      return <AbsoluteFill style={{ pointerEvents: 'none' }}>
        <svg width={W} height={H}>{Array.from({ length: 90 }, (_, i) => {
          const speed = 38 + r(`rain-s${i}`) * 22;
          const x = r(`rain-x${i}`) * (W + 300) - 150;
          const y = ((r(`rain-y${i}`) * H + f * speed) % (H + 200)) - 100;
          return <line key={i} x1={x - y * 0.12} y1={y} x2={x - (y + 46) * 0.12} y2={y + 46} stroke="rgba(210,225,255,0.45)" strokeWidth={2} strokeLinecap="round" />;
        })}</svg>
      </AbsoluteFill>;
    case 'snow':
      return <AbsoluteFill style={{ pointerEvents: 'none' }}>
        {Array.from({ length: 70 }, (_, i) => {
          const size = 4 + r(`snow-r${i}`) * 9;
          const y = ((r(`snow-y${i}`) * H + f * (1.2 + size * 0.25)) % (H + 40)) - 20;
          const x = r(`snow-x${i}`) * W + Math.sin((f + i * 17) / 24) * 22;
          return <div key={i} style={{ position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: '50%', background: 'rgba(255,255,255,0.85)',
            filter: size > 9 ? 'blur(1.5px)' : undefined }} />;
        })}
      </AbsoluteFill>;
    case 'dust':
    case 'fireflies': {
      const glow = effect === 'fireflies';
      return <AbsoluteFill style={{ pointerEvents: 'none' }}>
        {Array.from({ length: glow ? 22 : 45 }, (_, i) => {
          const x = r(`${effect}-x${i}`) * W + Math.sin((f + i * 31) / (40 + i)) * 40;
          const y = (r(`${effect}-y${i}`) * H - f * (glow ? 0.25 : 0.45) + H) % H;
          const size = glow ? 6 + r(`${effect}-s${i}`) * 6 : 2 + r(`${effect}-s${i}`) * 4;
          const twinkle = 0.35 + 0.65 * Math.abs(Math.sin((f + i * 13) / (glow ? 9 : 22)));
          return <div key={i} style={{ position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: '50%',
            background: glow ? '#FFE27A' : 'rgba(255,236,200,0.9)', opacity: twinkle * (glow ? 1 : 0.6),
            boxShadow: glow ? '0 0 14px 6px rgba(255,214,90,0.55)' : undefined }} />;
        })}
      </AbsoluteFill>;
    }
    case 'sparkle':
      return <AbsoluteFill style={{ pointerEvents: 'none' }}>
        {Array.from({ length: 16 }, (_, i) => {
          const cycle = 40 + Math.round(r(`sp-c${i}`) * 30);
          const t = ((f + i * 11) % cycle) / cycle;
          const x = focus.x * W + (r(`sp-x${i}`) - 0.5) * 520;
          const y = focus.y * H + (r(`sp-y${i}`) - 0.5) * 520;
          const s = Math.sin(t * Math.PI) * (18 + r(`sp-s${i}`) * 18);
          return <svg key={i} width={s * 2} height={s * 2} style={{ position: 'absolute', left: x - s, top: y - s, opacity: Math.sin(t * Math.PI) }} viewBox="-10 -10 20 20">
            <path d="M0 -10 L2 -2 L10 0 L2 2 L0 10 L-2 2 L-10 0 L-2 -2 Z" fill="#FFF6C8" />
          </svg>;
        })}
      </AbsoluteFill>;
  }
}
