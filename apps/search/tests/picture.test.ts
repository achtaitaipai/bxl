import { describe, expect, it } from 'vitest';

import { enlarge, PICTURE_SIZE } from '#/picture';

const at = (picture: Float32Array, channel: number, x: number, y: number) =>
  picture[(channel * PICTURE_SIZE + y) * PICTURE_SIZE + x] ?? NaN;

describe('enlarge', () => {
  it('draws an empty canvas white', () => {
    const picture = enlarge('-'.repeat(64));

    expect(picture).toHaveLength(3 * PICTURE_SIZE * PICTURE_SIZE);
    expect(picture.every((value) => value === 1)).toBe(true);
  });

  it('keeps each side of the drawing on its side, and its colour', () => {
    // Red on the left half, nothing on the right.
    const picture = enlarge('4444----'.repeat(8));

    // #fa5252, from 0…255 to -1…1.
    expect(at(picture, 0, 10, 112)).toBeCloseTo(0xfa / 127.5 - 1, 5);
    expect(at(picture, 1, 10, 112)).toBeCloseTo(0x52 / 127.5 - 1, 5);
    expect(at(picture, 1, 213, 112)).toBe(1);
    // …and blurs from one to the other, which is the point.
    const middle = at(picture, 1, 112, 112);
    expect(middle).toBeGreaterThan(0x52 / 127.5 - 1);
    expect(middle).toBeLessThan(1);
  });
});
