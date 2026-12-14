import { describe, expect, it } from 'vitest';
import { usesPortraitPublicFraming } from '@/features/commercial-map/public/publicCameraFraming';

describe('public portrait framing', () => {
  it('uses CSS dimensions so a high-DPR phone receives the same rules', () => {
    expect(usesPortraitPublicFraming(375, 400)).toBe(true);
    expect(usesPortraitPublicFraming(430, 690)).toBe(true);
    expect(usesPortraitPublicFraming(431, 690)).toBe(false);
    expect(usesPortraitPublicFraming(430, 400)).toBe(false);
    expect(usesPortraitPublicFraming(0, 0)).toBe(false);
  });
});
