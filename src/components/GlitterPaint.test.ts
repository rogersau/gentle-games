import { getGlitterFinishes, glitterTile } from './GlitterPaint';

describe('GlitterPaint', () => {
  it('keeps the same seamless grain layout across drawing and colouring scales', () => {
    const coordinates = (size: number) =>
      glitterTile(size).flatMap((path) => path.match(/-?\d+\.\d+/g)?.map(Number) ?? []);

    const drawing = coordinates(64);
    const coloring = coordinates(128);

    expect(drawing.length).toBeGreaterThan(196 * 12);
    expect(coloring).toHaveLength(drawing.length);
    drawing.forEach((value, index) => expect(coloring[index] / 2).toBeCloseTo(value, 1));
  });

  it('produces 6 non-empty finish layers including specular glints', () => {
    const layers = glitterTile(64);
    expect(layers).toHaveLength(6);
    layers.forEach((layer) => expect(layer.length).toBeGreaterThan(0));
  });

  it('derives hue-harmonized finishes for pale, mid, dark, and fallback colours', () => {
    const pale = getGlitterFinishes('#FFEAA7');
    const mid = getGlitterFinishes('#FF6B6B');
    const dark = getGlitterFinishes('#5A5A5A');
    const fallback = getGlitterFinishes('invalid');

    expect(pale).toHaveLength(6);
    expect(mid).toHaveLength(6);
    expect(dark).toHaveLength(6);
    expect(fallback).toHaveLength(6);

    // Pale yellow should use warm golden depth facets, never dark purple-black
    expect(pale[0].fill).not.toBe('#231631');
    // Different hues produce distinct metallic depth facets
    expect(mid[0].fill).not.toBe(dark[0].fill);
  });
});
