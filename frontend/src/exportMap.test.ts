import { afterEach, expect, it, vi } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { finalizeRaster } from './exportMap';

afterEach(() => vi.unstubAllGlobals());

it('preserves the rounded export size when canvas truncates the fractional short edge', () => {
  vi.stubGlobal('document', { createElement: () => createCanvas(1, 1) });
  const truncated = createCanvas(2048, 1228);
  const result = finalizeRaster(truncated as unknown as HTMLCanvasElement, { width: 2048, height: 1229 }, false);
  expect([result.width, result.height]).toEqual([2048, 1229]);
});
