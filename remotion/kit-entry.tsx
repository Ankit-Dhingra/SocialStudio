// Scene-kit reel entry: renders any resolved kit reel spec (see src/modules/kit/reel-spec.ts).
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { KitReel, type KitReelProps } from '../src/modules/video/kit/KitReel.js';

const defaults: KitReelProps = { reel: { header: { series: '', topic: '', brand: '' }, assets: [], shots: [], total: 30, warnings: [] }, images: {}, narration: [] };

function Root() {
  return <Composition id="KitReel" component={KitReel} width={1080} height={1920} fps={30} durationInFrames={30} defaultProps={defaults}
    calculateMetadata={({ props }) => ({ durationInFrames: props.reel.total })} />;
}
registerRoot(Root);
