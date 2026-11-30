import { describe, expect, it } from 'vitest';
import { buildingBlock } from './sprites';

// The Construction yard stands on a raised base that fills its footprint;
// only the slab in front of the hangar door (+u, +v corner) is at ground level.
describe('Construction yard footprint', () => {
  const b = buildingBlock('yard');
  const solidAt = (u: number, v: number) => b.solid[Math.floor(v + b.ry) * b.nx + Math.floor(u + b.rx)] === 1;
  it('is solid on the raised base', () => {
    expect(solidAt(-20, -10)).toBe(true);
    expect(solidAt(-5, 15)).toBe(true);
    expect(solidAt(13, -10)).toBe(true); // the hangar
  });
  it('leaves the slab in front of the door open', () => {
    expect(solidAt(4, 8)).toBe(false);
    expect(solidAt(20, 20)).toBe(false);
  });
});
