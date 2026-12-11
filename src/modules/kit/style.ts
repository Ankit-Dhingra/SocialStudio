// Story image prompts. The style paragraph comes from the reel's theme (Dark, Light, Cartoon, Whiteboard),
// whichever tool generates the image (Cloudflare, ChatGPT, others).
import { themeImageStyle } from './themes.js';

const sheetFraming = 'Character sheet: the person (or people) full body, standing, front view, relaxed natural pose, plain light background, nothing else in the frame.';
const keepSame = 'Keep exactly the same people as in the reference image: same faces, hairstyles, skin tones, clothes and art style. Only the pose, place, camera angle and expression change.';
// A variant of a story image: the next "animation frame" of the same shot.
const sameFrame = 'Redraw the reference image as the next moment of the same shot: identical camera angle, framing, background, lighting, art style and people in the same places. Change ONLY what this prompt describes (expressions, hands, what they hold or do).';

/** Full image prompt for one story asset. A character sheet gets plain framing; a pose made from a sheet is told to keep the people the same. */
export function storyImagePrompt(scene: string, theme?: string, options: { role?: 'character' | 'scene'; reference?: boolean; variant?: boolean } = {}) {
  const keep = !options.reference || options.role === 'character' ? '' : options.variant ? sameFrame : keepSame;
  return [scene.trim(), options.role === 'character' ? sheetFraming : '', themeImageStyle(theme), keep].filter(Boolean).join('\n\n');
}

/** What a person pastes into ChatGPT (or any image tool) for one asset. */
export function manualImagePrompt(scene: string, options: { reference?: boolean; theme?: string; role?: 'character' | 'scene' } = {}) {
  return [
    'Generate ONE image for my explainer reel. Portrait 1024×1536 (vertical).',
    options.reference ? 'Keep the SAME people, clothes, art style and location as the previous image in this chat; only change what the scene below says.' : '',
    '',
    storyImagePrompt(scene, options.theme, { role: options.role }),
  ].filter(line => line !== '').join('\n');
}
