import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { decodeTerrarium, type HeightGrid } from './elevation';
import { buildSolid, defaultBands, triangleBands } from './mesh';
import { build3mf, paintCode } from './threemf';

function cone(cols = 30, rows = 20): HeightGrid {
  const heights = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) heights[j * cols + i] = Math.max(-50, 3000 - 200 * Math.hypot(i - cols / 2, j - rows / 2));
  return { cols, rows, heights, widthM: 30_000, heightM: 20_000, min: -50, max: 3000 };
}

describe('terrarium', () => {
  it('decodes sea level and peaks', () => {
    expect(decodeTerrarium(128, 0, 0)).toBe(0);
    expect(decodeTerrarium(139, 197, 0)).toBe(3013);
  });
});

describe('solid', () => {
  const grid = cone();
  const solid = buildSolid(grid, { sizeMm: 120, baseMm: 3, exaggeration: 2 });

  it('is closed: every edge is shared by exactly two triangles in opposite directions', () => {
    const edges = new Map<string, number>();
    const t = solid.triangles;
    for (let f = 0; f < t.length; f += 3) {
      for (let k = 0; k < 3; k++) {
        const a = t[f + k];
        const b = t[f + ((k + 1) % 3)];
        edges.set(`${a},${b}`, (edges.get(`${a},${b}`) ?? 0) + 1);
      }
    }
    for (const [key, n] of edges) {
      const [a, b] = key.split(',');
      expect(n).toBe(1);
      expect(edges.get(`${b},${a}`)).toBe(1);
    }
  });

  it('faces outward (positive volume) and fits the requested size', () => {
    const p = solid.positions;
    const t = solid.triangles;
    let vol = 0;
    for (let f = 0; f < t.length; f += 3) {
      const [a, b, c] = [t[f] * 3, t[f + 1] * 3, t[f + 2] * 3];
      vol +=
        (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) -
          p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) +
          p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) /
        6;
    }
    expect(vol).toBeGreaterThan(0);
    let maxX = 0;
    for (let v = 0; v < p.length; v += 3) maxX = Math.max(maxX, p[v]);
    expect(maxX).toBeCloseTo(120, 3);
    expect(solid.zOf(grid.min)).toBe(3);
  });

  it('assigns default bands, sea first, walls unpainted', () => {
    const bands = defaultBands(grid);
    expect(bands).toHaveLength(4);
    expect(bands[0].upTo).toBe(1);
    const fb = triangleBands(solid, grid, bands);
    const used = new Set(fb.slice(0, solid.topCount));
    expect([...used].sort()).toEqual([0, 1, 2, 3]);
    expect(fb[solid.topCount]).toBe(-1);
  });
});

describe('3mf', () => {
  it('encodes Bambu/Prusa paint states', () => {
    expect([1, 2, 3, 4, 5].map(paintCode)).toEqual(['4', '8', '0C', '1C', '2C']);
  });

  it('writes painted and material variants', () => {
    const grid = cone(10, 10);
    const solid = buildSolid(grid, { sizeMm: 50, baseMm: 2, exaggeration: 1 });
    const bands = defaultBands(grid);
    const fb = triangleBands(solid, grid, bands);
    const colors = bands.map((b) => b.color);
    const painted = strFromU8(unzipSync(build3mf(solid, fb, colors, 'painted'))['3D/3dmodel.model']);
    expect(painted).toContain('paint_color="1C"');
    expect(painted).toMatch(/paint_color="(\w+)" slic3rpe:mmu_segmentation="\1"/);
    const files = unzipSync(build3mf(solid, fb, colors, 'materials'));
    expect(Object.keys(files).sort()).toEqual(['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels']);
    const mat = strFromU8(files['3D/3dmodel.model']);
    expect(mat).toContain('<base name="Band 4" displaycolor="#FFFFFFFF"/>');
    expect(mat).toContain('pid="1" p1="3"');
  });
});
