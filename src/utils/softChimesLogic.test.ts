import {
  CHIME_SCALES,
  generateGentleBreezeSequence,
  getChimeIndexAtX,
  getChimesForScale,
} from './softChimesLogic';

describe('softChimesLogic', () => {
  it('provides six pentatonic bars with descending heights and distinct tints for every scale', () => {
    for (const scale of CHIME_SCALES) {
      const chimes = getChimesForScale(scale);
      expect(chimes).toHaveLength(6);
      expect(new Set(chimes.map((c) => c.tint)).size).toBe(6);
      for (let i = 1; i < chimes.length; i += 1) {
        expect(chimes[i].frequency).toBeGreaterThan(chimes[i - 1].frequency);
        expect(chimes[i].heightRatio).toBeLessThan(chimes[i - 1].heightRatio);
      }
    }
  });

  it('maps horizontal positions across the rack to valid chime bar indices', () => {
    expect(getChimeIndexAtX(-5, 300, 6)).toBeNull();
    expect(getChimeIndexAtX(305, 300, 6)).toBeNull();
    expect(getChimeIndexAtX(0, 300, 6)).toBe(0);
    expect(getChimeIndexAtX(150, 300, 6)).toBe(3);
    expect(getChimeIndexAtX(299, 300, 6)).toBe(5);
    expect(getChimeIndexAtX(100, 0, 6)).toBeNull();
  });

  it('generates calm in-bounds pentatonic breeze sequences', () => {
    const seq = generateGentleBreezeSequence(6, () => 0.1);
    expect(seq).toHaveLength(6);
    for (const idx of seq) {
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(6);
    }
  });
});
