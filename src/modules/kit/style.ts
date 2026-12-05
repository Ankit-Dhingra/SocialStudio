// Channel art direction shared by every story image, whichever tool generates it (Cloudflare, ChatGPT, others).
export const channelImageStyle = `Style: premium semi-realistic digital illustration, like a high-end animated film still.
Clean confident linework, soft painterly shading, cinematic lighting with warm practical lights against cool blue dusk or night.
Rich but controlled colours, deep shadows, slightly desaturated background, crisp subject. Indian setting and Indian people unless the scene says otherwise.
Vertical 9:16 portrait frame. Keep the top 25% simple (sky, wall, ceiling) and the bottom 25% simple and dark: text and captions are added later.
Strictly no text, no letters, no numbers, no logos, no UI, no watermarks anywhere in the image. Screens face away from the viewer or are dark.`;

/** Full image prompt for one story asset. */
export function storyImagePrompt(scene: string) {
  return `${scene.trim()}\n\n${channelImageStyle}`;
}

/** What a person pastes into ChatGPT (or any image tool) for one asset. */
export function manualImagePrompt(scene: string, options: { reference?: boolean } = {}) {
  return [
    'Generate ONE image for my tech-explainer reel. Portrait 1024×1536 (vertical).',
    options.reference ? 'Keep the SAME person, clothes and location as the previous image in this chat; only change what the scene below says.' : '',
    '',
    storyImagePrompt(scene),
  ].filter(line => line !== '').join('\n');
}
