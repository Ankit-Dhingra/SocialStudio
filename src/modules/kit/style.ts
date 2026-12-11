// Story image prompts. The style paragraph comes from the reel's theme (Dark, Light, Cartoon, Whiteboard),
// whichever tool generates the image (Cloudflare, ChatGPT, others).
import { themeImageStyle } from './themes.js';

/** Full image prompt for one story asset. */
export function storyImagePrompt(scene: string, theme?: string) {
  return `${scene.trim()}\n\n${themeImageStyle(theme)}`;
}

/** What a person pastes into ChatGPT (or any image tool) for one asset. */
export function manualImagePrompt(scene: string, options: { reference?: boolean; theme?: string } = {}) {
  return [
    'Generate ONE image for my explainer reel. Portrait 1024×1536 (vertical).',
    options.reference ? 'Keep the SAME people, clothes, art style and location as the previous image in this chat; only change what the scene below says.' : '',
    '',
    storyImagePrompt(scene, options.theme),
  ].filter(line => line !== '').join('\n');
}
