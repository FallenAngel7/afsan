import { describe, expect, it } from 'vitest';
import { clampOffset, coverScale, cropRect, outputSize } from './cropAvatar';

const landscape = { width: 1000, height: 500 };

describe('cropAvatar', () => {
  it('covers the frame with the short edge at zoom 1', () => {
    expect(coverScale(landscape, 250, 1)).toBe(0.5);
    expect(coverScale(landscape, 250, 0.2)).toBe(0.5); // zoom never goes below 1
  });

  it('centres the crop with no offset', () => {
    const rect = cropRect(landscape, 250, 1, { x: 0, y: 0 });
    expect(rect.side).toBe(500);
    expect(rect.sx).toBe(250);
    expect(rect.sy).toBe(0);
  });

  it('clamps dragging so the frame stays inside the image', () => {
    expect(clampOffset(landscape, 250, 1, { x: 9999, y: 9999 })).toEqual({ x: 125, y: 0 });
    const rect = cropRect(landscape, 250, 1, { x: -9999, y: 0 });
    expect(rect.sx).toBe(500); // right edge
    expect(rect.sx + rect.side).toBe(1000);
  });

  it('zooming in shrinks the source square', () => {
    const rect = cropRect(landscape, 250, 2, { x: 0, y: 0 });
    expect(rect.side).toBe(250);
    expect(rect.sy).toBe(125);
  });

  it('never upscales and caps the output edge', () => {
    expect(outputSize({ sx: 0, sy: 0, side: 300.7 })).toBe(300);
    expect(outputSize({ sx: 0, sy: 0, side: 4000 })).toBe(768);
  });
});
