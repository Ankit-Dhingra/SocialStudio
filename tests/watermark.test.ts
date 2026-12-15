// The watermark must stay large, inside the frame, clear of the captions, and never rest in one place.
import assert from 'node:assert/strict';
import test from 'node:test';
import { watermarkCentre } from '../src/modules/video/kit/Watermark.js';

test('the watermark keeps to the middle of the frame and keeps moving', () => {
  const seconds = Array.from({ length: 1200 }, (_, i) => i / 10);
  const points = seconds.map(watermarkCentre);
  for (const { x, y } of points) {
    assert.ok(x - 310 >= 0 && x + 310 <= 1080, `x ${x}`);
    assert.ok(y > 400 && y < 1400, `y ${y}`);
  }
  // In any 3 seconds it has moved well away from where it was.
  for (let i = 0; i + 30 < points.length; i++) {
    const part = points.slice(i, i + 31);
    const spread = Math.max(...part.map(p => Math.hypot(p.x - part[0].x, p.y - part[0].y)));
    assert.ok(spread > 60, `still at ${seconds[i]}s (${spread.toFixed(0)}px)`);
  }
});
