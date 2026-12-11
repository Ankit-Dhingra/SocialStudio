import React, { useMemo } from 'react';
import { useCurrentFrame } from 'remotion';
import { toHinglish } from './hinglish-text.js';
import { VideoDesignTokens as design } from './design-system.js';

interface KineticCaptionsProps {
  narration: string;
  durationInFrames: number;
  wordFrames?: number[];
  highlightColor?: string;
  useBackdrop?: boolean;
  /** Theme overrides (scene-kit reels); default is the dark channel look. */
  ink?: string;
  backdrop?: string;
  fontFamily?: string;
  fontWeight?: number;
  /** Scene-kit reels: bigger captions, placed lower, fewer words at a time. */
  fontSize?: number;
  top?: number;
  chunkSize?: number;
}

export const KineticCaptions: React.FC<KineticCaptionsProps> = ({
  narration,
  wordFrames,
  durationInFrames,
  highlightColor = design.colors.cyan,
  useBackdrop = false,
  ink = design.colors.ink,
  backdrop = `${design.colors.canvas}eb`,
  fontFamily = design.typography.fontFamilySans,
  fontWeight = 750,
  fontSize = design.typography.caption,
  top = 1920 - design.safeMargin.bottom,
  chunkSize = 4,
}) => {
  const frame = useCurrentFrame();

  // Strip any SSML tags (e.g. <break time="0.4s"/>) so only spoken words are displayed
  const words = useMemo(() => narration.replace(/<[^>]+>/g, ' ').trim().split(/\s+/)
    .filter(Boolean).map(toHinglish), [narration]);
  if (!words.length) return null;

  // Group into chunks of 3-4 words for optimal mobile reading speed
  const CHUNK_SIZE = chunkSize;
  if (frame >= durationInFrames) return null;
  const timed = wordFrames?.length === words.length && wordFrames.every(Number.isFinite);
  const nextWord = timed ? wordFrames.findIndex(start => start > frame) : -1;
  const activeIndex = timed
    ? (nextWord === -1 ? words.length - 1 : nextWord - 1)
    : Math.min(words.length - 1, Math.floor(frame * words.length / durationInFrames));
  if (activeIndex < 0) return null;
  const firstIndex = Math.floor(activeIndex / CHUNK_SIZE) * CHUNK_SIZE;
  const activeChunk = words.slice(firstIndex, firstIndex + CHUNK_SIZE);
  const activeWordInChunkIndex = activeIndex - firstIndex;
  return (
    <div
      style={{
        position: 'absolute',
        top,
        left: design.safeMargin.left + 20,
        right: design.safeMargin.right,
        display: 'flex',
        justifyContent: 'center',
        flexWrap: 'wrap',
        alignContent: 'flex-start',
        gap: '8px 10px',
        pointerEvents: 'none',
        zIndex: 50,
        ...(useBackdrop ? { background: backdrop, borderRadius: design.radius.card, padding: fontSize > 50 ? '12px 20px' : '8px 14px' } : {}),
      }}
    >
      {activeChunk.map((word, idx) => {
        const isActive = idx === activeWordInChunkIndex;
        return (
          <span
            key={idx}
            style={{
              fontFamily,
              fontSize,
              display: 'inline-block',
              transform: isActive && fontSize > 50 ? 'scale(1.08)' : undefined,
              fontWeight,
              lineHeight: 1.2,
              padding: '3px 7px',
              color: isActive ? highlightColor : ink,
              overflowWrap: 'anywhere',
              maxWidth: '100%',
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};
