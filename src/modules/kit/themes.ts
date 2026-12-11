// Reel themes: one set of settings that every scene, the background, the captions and the story image style read.
// The user picks a theme per reel; the visual plan (spec) never chooses it, so any plan renders in any theme.

export const themeIds = ['dark', 'light', 'cartoon', 'whiteboard'] as const;
export type ThemeId = typeof themeIds[number];

export interface ThemePalette {
  canvas: string; surface: string; elevated: string; cap: string; border: string;
  ink: string; body: string; secondary: string; detail: string;
  cyan: string; purple: string; green: string; amber: string; red: string; whatsapp: string;
  /** Text on a solid accent chip or button. */
  onAccent: string;
}

export interface Theme {
  id: ThemeId;
  label: string;
  description: string;
  palette: ThemePalette;
  /** RGB (comma-separated) for hairlines and idle borders, for glass panels over images, and for shadows. */
  lineRgb: string; glassRgb: string; panelRgb: string; shadowRgb: string; shadowStrength: number;
  /** neon: coloured glow · soft: light coloured shadow · hard: offset ink shadow (cartoon) · none. */
  glow: 'neon' | 'soft' | 'hard' | 'none';
  /** Border thickness for boxes, chips and cards. */
  stroke: number;
  /** Whiteboard boxes get hand-drawn corners. */
  sketch: boolean;
  fonts: { sans: string; mono: string; display: string };
  /** Display text weight (titles); handwriting fonts look wrong at 900. */
  displayWeight: number;
  background: 'grid' | 'dots' | 'halftone' | 'board';
  captions: { ink: string; highlight: string; backdrop: string };
  /** Added to every story image prompt. */
  imageStyle: string;
  /** Text on story images (titles, questions) needs contrast against the photo, whatever the theme. */
  storyText: { ink: string; shadow: string };
}

const inter = '"BTS Inter", Inter, system-ui, sans-serif';
const jetbrains = '"BTS JetBrains Mono", "JetBrains Mono", ui-monospace, monospace';
// Loaded only if the font files are present (remotion/public/fonts); otherwise these fall back to Inter.
const rounded = '"BTS Baloo", "Baloo 2", "BTS Inter", Inter, system-ui, sans-serif';
const hand = '"BTS Kalam", Kalam, "Comic Sans MS", "BTS Inter", cursive';

const textFree = 'Strictly no text, no letters, no numbers, no logos, no UI, no watermarks anywhere in the image. Screens face away from the viewer or are dark.';
const framing = 'Vertical 9:16 portrait frame. Keep the top 20% simple (sky, wall, ceiling): a title is added there later. Indian setting and Indian people unless the scene says otherwise.';

export const themes: Record<ThemeId, Theme> = {
  dark: {
    id: 'dark', label: 'Dark', description: 'Glowing tech look on a dark grid',
    palette: {
      canvas: '#05070B', surface: '#111827', elevated: '#171D26', cap: '#172D37', border: 'rgba(255,255,255,0.14)',
      ink: '#F8FAFC', body: '#CBD5E1', secondary: '#94A3B8', detail: '#64748B',
      cyan: '#67E8F9', purple: '#8B5CF6', green: '#22C55E', amber: '#F59E0B', red: '#EF4444', whatsapp: '#25D366', onAccent: '#05070B',
    },
    lineRgb: '255,255,255', glassRgb: '5,7,11', panelRgb: '17,24,39', shadowRgb: '0,0,0', shadowStrength: 1,
    glow: 'neon', stroke: 2, sketch: false,
    fonts: { sans: inter, mono: jetbrains, display: inter }, displayWeight: 900,
    background: 'grid',
    captions: { ink: '#F8FAFC', highlight: '#67E8F9', backdrop: 'rgba(5,7,11,0.92)' },
    imageStyle: `Style: premium semi-realistic digital illustration, like a high-end animated film still.
Clean confident linework, soft painterly shading, cinematic lighting with warm practical lights against cool blue dusk or night.
Rich but controlled colours, deep shadows, slightly desaturated background, crisp subject.`,
    storyText: { ink: '#F8FAFC', shadow: 'rgba(0,0,0,0.75)' },
  },
  light: {
    id: 'light', label: 'Light', description: 'Clean white cards with soft shadows',
    palette: {
      canvas: '#F5F7FB', surface: '#FFFFFF', elevated: '#FFFFFF', cap: '#E0F2FE', border: 'rgba(15,23,42,0.12)',
      ink: '#0F172A', body: '#334155', secondary: '#475569', detail: '#94A3B8',
      cyan: '#0284C7', purple: '#7C3AED', green: '#16A34A', amber: '#D97706', red: '#DC2626', whatsapp: '#16A34A', onAccent: '#FFFFFF',
    },
    lineRgb: '15,23,42', glassRgb: '255,255,255', panelRgb: '255,255,255', shadowRgb: '15,23,42', shadowStrength: 0.35,
    glow: 'soft', stroke: 2, sketch: false,
    fonts: { sans: inter, mono: jetbrains, display: inter }, displayWeight: 900,
    background: 'dots',
    captions: { ink: '#0F172A', highlight: '#0284C7', backdrop: 'rgba(255,255,255,0.94)' },
    imageStyle: `Style: clean modern flat illustration with soft gradients, bright natural daylight, airy pastel colours, gentle shadows.
Simple shapes, friendly characters, uncluttered background, crisp subject.`,
    storyText: { ink: '#0F172A', shadow: 'rgba(255,255,255,0.85)' },
  },
  cartoon: {
    id: 'cartoon', label: 'Cartoon', description: 'Bright 2D comic look with bold outlines',
    palette: {
      canvas: '#FFF3DC', surface: '#FFFFFF', elevated: '#FFFDF7', cap: '#FFE3A3', border: '#1F1A17',
      ink: '#1F1A17', body: '#3A322C', secondary: '#5C5048', detail: '#9A8C80',
      cyan: '#00A6D6', purple: '#7C4DFF', green: '#22B35E', amber: '#FF9F1C', red: '#F2463A', whatsapp: '#22B35E', onAccent: '#1F1A17',
    },
    lineRgb: '31,26,23', glassRgb: '255,253,247', panelRgb: '255,253,247', shadowRgb: '31,26,23', shadowStrength: 0.4,
    glow: 'hard', stroke: 4, sketch: false,
    fonts: { sans: rounded, mono: rounded, display: rounded }, displayWeight: 800,
    background: 'halftone',
    captions: { ink: '#1F1A17', highlight: '#F2463A', backdrop: 'rgba(255,253,247,0.97)' },
    imageStyle: `Style: bright 2D cartoon illustration, Indian comic / animated-series look. Bold clean black outlines, flat cel-shaded colours,
cheerful saturated palette, warm daylight, expressive friendly characters with big readable poses and faces, detailed but clean background.`,
    storyText: { ink: '#FFFFFF', shadow: 'rgba(31,26,23,0.9)' },
  },
  whiteboard: {
    id: 'whiteboard', label: 'Whiteboard', description: 'Hand-drawn marker sketches on a white board',
    palette: {
      canvas: '#FBFBF8', surface: '#FFFFFF', elevated: '#FFFFFF', cap: '#EEF2FF', border: '#2B2B2B',
      ink: '#222222', body: '#333333', secondary: '#555555', detail: '#8A8A8A',
      cyan: '#1D4ED8', purple: '#7E22CE', green: '#15803D', amber: '#C2410C', red: '#DC2626', whatsapp: '#15803D', onAccent: '#FFFFFF',
    },
    lineRgb: '34,34,34', glassRgb: '255,255,255', panelRgb: '255,255,255', shadowRgb: '0,0,0', shadowStrength: 0.12,
    glow: 'none', stroke: 3, sketch: true,
    fonts: { sans: hand, mono: hand, display: hand }, displayWeight: 700,
    background: 'board',
    captions: { ink: '#222222', highlight: '#DC2626', backdrop: 'rgba(255,255,255,0.96)' },
    imageStyle: `Style: hand-drawn whiteboard sketch, black marker line art on a clean white background with a few flat marker colour accents
(blue, red, green). Simple expressive doodle characters, loose confident strokes, lots of white space, no shading or gradients.`,
    storyText: { ink: '#222222', shadow: 'rgba(255,255,255,0.9)' },
  },
};

export const defaultTheme: ThemeId = 'dark';

export function themeOf(id: string | undefined): Theme {
  return themes[(themeIds as readonly string[]).includes(id ?? '') ? id as ThemeId : defaultTheme];
}

/** Style paragraph for story images in this theme (scene description goes before it). */
export function themeImageStyle(id: string | undefined): string {
  return `${themeOf(id).imageStyle}\n${framing}\n${textFree}`;
}
