// The DYC Studio watermark on reels made before the account's first paid pack. It is large and always moving through the
// middle of the frame (never at an edge), so it can't be cropped away or covered with one fixed blur or sticker.
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';

const BOX = { width: 620, height: 190 };
/** Where its centre may be: well inside the frame, and above the captions so the words stay readable. */
const AREA = { left: 350, right: 730, top: 480, bottom: 1330 };
/** Seconds to cross and come back. They don't divide each other, so the path doesn't repeat within a reel. */
const PERIOD = { x: 11, y: 17 };

/** 0 → 1 → 0 with soft turns. */
const sway = (seconds: number, period: number, phase: number) => (1 - Math.cos(((seconds / period) + phase) * 2 * Math.PI)) / 2;

export function watermarkCentre(seconds: number) {
  return {
    x: AREA.left + (AREA.right - AREA.left) * sway(seconds, PERIOD.x, 0.1),
    y: AREA.top + (AREA.bottom - AREA.top) * sway(seconds, PERIOD.y, 0.3),
  };
}

export function Watermark() {
  const { fps } = useVideoConfig();
  const { x, y } = watermarkCentre(useCurrentFrame() / fps);
  // White with a dark edge reads on every look, light or dark.
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: x - BOX.width / 2, top: y - BOX.height / 2, ...BOX, transform: 'rotate(-10deg)', opacity: 0.42,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff',
        fontFamily: '"BTS Inter", Inter, system-ui, sans-serif', filter: 'drop-shadow(0 0 3px rgba(0,0,0,0.9)) drop-shadow(0 3px 10px rgba(0,0,0,0.6))' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: 96, fontWeight: 850, letterSpacing: -3, lineHeight: 1, whiteSpace: 'nowrap' }}>
          <svg width={74} height={74} viewBox="0 0 16 16"><path d="M5 2.6 L13.4 8 L5 13.4 Z" fill="#fff" stroke="#fff" strokeWidth={1.2} strokeLinejoin="round" /></svg>
          DYC Studio
        </div>
        <div style={{ marginTop: 14, fontSize: 34, fontWeight: 650, letterSpacing: 5 }}>dycstudio.in</div>
      </div>
    </AbsoluteFill>
  );
}
