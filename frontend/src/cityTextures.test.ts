import { expect, it } from 'vitest';
import { cityTexture, textureScale } from './cityTextures';

it('has no cached tiles before loading and scales them to match the 2.5D buildings', () => {
  expect(cityTexture('cobblestone', 'classic')).toBeUndefined();
  expect(cityTexture('grass', 'not-a-style')).toBeUndefined();
  expect(textureScale).toBe(.35);
});
