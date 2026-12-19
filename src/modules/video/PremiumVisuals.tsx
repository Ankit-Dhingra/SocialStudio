import React, { useEffect, type CSSProperties, type ReactNode } from 'react';
import { AbsoluteFill, Easing, interpolate, staticFile, useCurrentFrame, useDelayRender, useVideoConfig } from 'remotion';
import { VideoDesignTokens as design } from './design-system.js';

const { colors } = design;
export const motionEase = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.22, 0.61, 0.36, 1) } as const;

let loadedFonts: Promise<unknown> | undefined;
export function EditorialFonts() {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  useEffect(() => {
    const handle = delayRender('Loading bundled editorial fonts');
    loadedFonts ??= Promise.all([
      new FontFace('BTS Inter', `url("${staticFile('fonts/Inter.ttf')}")`, { weight: '100 900' }).load(),
      new FontFace('BTS JetBrains Mono', `url("${staticFile('fonts/JetBrainsMono.ttf')}")`, { weight: '100 800' }).load(),
      // Theme fonts (scene kit): rounded comic for Cartoon, handwriting for Whiteboard. Both cover Latin and Devanagari.
      new FontFace('BTS Baloo', `url("${staticFile('fonts/Baloo2.ttf')}")`, { weight: '400 800' }).load(),
      new FontFace('BTS Kalam', `url("${staticFile('fonts/Kalam-Regular.ttf')}")`, { weight: '400' }).load(),
      new FontFace('BTS Kalam', `url("${staticFile('fonts/Kalam-Bold.ttf')}")`, { weight: '700' }).load(),
    ]).then(fonts => fonts.forEach(font => (document.fonts as FontFaceSet & Set<FontFace>).add(font)));
    void loadedFonts.then(() => continueRender(handle), cancelRender);
    return () => continueRender(handle);
  }, [delayRender, continueRender, cancelRender]);
  return null;
}

export function PremiumGridBackground() {
  return <AbsoluteFill aria-hidden style={{
    pointerEvents: 'none', backgroundColor: colors.canvas,
    backgroundImage: `radial-gradient(ellipse at 50% 38%, transparent 16%, ${colors.canvas}ce 91%), linear-gradient(${colors.grid} 1px, transparent 1px), linear-gradient(90deg, ${colors.grid} 1px, transparent 1px), radial-gradient(ellipse at 24% 29%, ${colors.cyan}17, transparent 40%), radial-gradient(ellipse at 76% 53%, ${colors.purple}19, transparent 39%), radial-gradient(ellipse at 50% 42%, ${colors.background}, transparent 68%)`,
    backgroundSize: 'auto, 56px 56px, 56px 56px, auto, auto, auto',
    backgroundPosition: 'center',
  }} />;
}

/** Colours for a phone drawn in a look other than the default dark one. */
export type PhoneLook = { screen: string; ink: string; body: string; edge: string };

export function IPhoneMockup({ children, width = 542, top = 212, left, screen = 'dark', reveal = true, style, look }: {
  children: ReactNode; width?: number; top?: number; left?: number;
  screen?: 'light' | 'dark'; reveal?: boolean; style?: CSSProperties; look?: PhoneLook;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = reveal ? interpolate(frame, [0, fps * design.motion.enter], [0, 1], motionEase) : 1;
  const chrome = look?.ink ?? (screen === 'light' ? '#1c1f24' : '#ffffff');
  const screenColor = look?.screen ?? (screen === 'light' ? '#f4f6f8' : colors.background);
  // Real iPhone 15 Pro proportions from the landing page mockup (437×896 body, 393×852 screen, 22 pt bezel).
  const pt = width / 437;
  const height = Math.round(width * (896 / 437));
  const btnStyle: CSSProperties = {
    position: 'absolute', width: Math.max(2.5, 3 * pt), borderRadius: 2,
    background: look ? 'linear-gradient(90deg, #9ca0a6, #d4d7dc)' : 'linear-gradient(90deg, #3A3C40, #7E8186)',
  };
  return <div style={{ position: 'absolute', width, height,
    left: left ?? (1020 - width) / 2, top, borderRadius: 77 * pt, boxSizing: 'border-box',
    background: look?.body ?? 'linear-gradient(145deg, #8C8F94 0%, #4D5056 18%, #2B2D31 50%, #5A5D63 82%, #9A9DA2 100%)',
    boxShadow: '0 0 0 1px rgba(255,255,255,0.12), 0 40px 80px -20px rgba(0,0,0,0.88)',
    opacity: 0.78 + 0.22 * progress, translate: `0 ${(1 - progress) * 18}px`, scale: 0.985 + progress * 0.015, ...style }}>
    {/* 4 side buttons matching iPhone 15 Pro */}
    <div aria-hidden style={{ ...btnStyle, left: -2.4 * pt, top: '18.5%', height: '3.6%' }} />
    <div aria-hidden style={{ ...btnStyle, left: -2.4 * pt, top: '25.5%', height: '7%' }} />
    <div aria-hidden style={{ ...btnStyle, left: -2.4 * pt, top: '34%', height: '7%' }} />
    <div aria-hidden style={{ ...btnStyle, right: -2.4 * pt, top: '28%', height: '11%', transform: 'scaleX(-1)' }} />
    {/* Dark inner bezel ring */}
    <div aria-hidden style={{ position: 'absolute', inset: 4 * pt, borderRadius: 73 * pt, background: look ? '#e5e7eb' : '#050506' }} />
    {/* Screen area */}
    <div style={{ position: 'absolute', inset: 16 * pt, borderRadius: 55 * pt,
      overflow: 'hidden', isolation: 'isolate', background: screenColor }}>
      {children}
      {/* Dynamic Island */}
      <div aria-hidden style={{ position: 'absolute', zIndex: 4, pointerEvents: 'none', top: 10.5 * pt, left: '50%',
        width: 122 * pt, height: 34 * pt, transform: 'translateX(-50%)', borderRadius: 99, background: '#020304',
        display: 'flex', justifyContent: 'flex-end', alignItems: 'center', paddingRight: 10 * pt, boxSizing: 'border-box' }}>
        <span style={{ width: 10 * pt, height: 10 * pt, borderRadius: '50%', background: '#17202b', boxShadow: 'inset 0 0 0 1px #263140' }} />
      </div>
      {/* Status bar (9:41 + signal + wifi + battery) */}
      <div aria-hidden style={{ position: 'absolute', pointerEvents: 'none', zIndex: 4, top: 14 * pt, left: 32 * pt, right: 26 * pt,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: chrome,
        fontSize: Math.round(16 * pt), fontWeight: 650, letterSpacing: '-0.01em' }}>
        <span>9:41</span>
        <span style={{ display: 'flex', gap: 5 * pt, alignItems: 'center' }}>
          <svg viewBox="0 0 18 12" style={{ height: 11 * pt, width: 'auto', fill: 'currentColor' }}>
            <rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" />
            <rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" />
          </svg>
          <svg viewBox="0 0 16 12" style={{ height: 11 * pt, width: 'auto', fill: 'currentColor' }}>
            <path d="M8 2.4c2.3 0 4.4.9 6 2.4l1.2-1.2A10.2 10.2 0 0 0 8 .7 10.2 10.2 0 0 0 .8 3.6L2 4.8a8.5 8.5 0 0 1 6-2.4Zm0 3.4c1.4 0 2.6.5 3.6 1.4l1.2-1.2A6.8 6.8 0 0 0 8 4.1 6.8 6.8 0 0 0 3.2 6l1.2 1.2c1-.9 2.2-1.4 3.6-1.4Zm0 3.4c.5 0 1 .2 1.3.5L8 11 6.7 9.7c.3-.3.8-.5 1.3-.5Z" />
          </svg>
          <svg viewBox="0 0 27 12" style={{ height: 11.5 * pt, width: 'auto', fill: 'currentColor' }}>
            <rect x="0.5" y="0.5" width="23" height="11" rx="3.4" fill="none" stroke="currentColor" opacity="0.45" />
            <rect x="2" y="2" width="20" height="8" rx="2" /><path d="M25 4v4c.8-.3 1.4-1.1 1.4-2S25.8 4.3 25 4Z" opacity="0.5" />
          </svg>
        </span>
      </div>
      {/* Home indicator */}
      <div aria-hidden style={{ position: 'absolute', zIndex: 4, pointerEvents: 'none', left: '50%', transform: 'translateX(-50%)',
        width: 134 * pt, bottom: 8 * pt, height: Math.max(4, 4.8 * pt), borderRadius: 9, background: chrome, opacity: 0.72 }} />
    </div>
  </div>;
}
