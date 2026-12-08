import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { PbfWriter } from 'pbf';
import { decodeTerrarium, toWorld, type HeightGrid } from './elevation';
import { buildSolid, COAST_STEP_MM, defaultBands, projectToModel, triangleBands, vertexBands } from './mesh';
import { build3mf, paintCode } from './threemf';
import { buildPrintedPreview } from './preview';
import { INLAND_WATER, LAND, OCEAN, parseWaterTile, rasterize } from './water';

function cone(cols = 30, rows = 20): HeightGrid {
  const heights = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) heights[j * cols + i] = Math.max(-50, 3000 - 200 * Math.hypot(i - cols / 2, j - rows / 2));
  const xs = Float64Array.from({ length: cols }, (_, i) => 0.1 + i * 0.001);
  const ys = Float64Array.from({ length: rows }, (_, j) => 0.3 + j * 0.001);
  return { cols, rows, heights, widthM: 30_000, heightM: 20_000, min: -50, max: 3000, xs, ys };
}

/** Encodes a minimal Mapbox Vector Tile with one "water" layer of polygons (rings in tile units). */
function waterTile(features: { cls: string; rings: [number, number][][] }[], extent = 4096): Uint8Array {
  const zz = (n: number) => (n << 1) ^ (n >> 31);
  const classes = [...new Set(features.map((f) => f.cls))];
  const pbf = new PbfWriter();
  pbf.writeMessage(3, (_: unknown, p: PbfWriter) => {
    p.writeVarintField(15, 2);
    p.writeStringField(1, 'water');
    for (const f of features) {
      p.writeMessage(2, (__: unknown, q: PbfWriter) => {
        q.writePackedVarint(2, [0, classes.indexOf(f.cls)]);
        q.writeVarintField(3, 3);
        const geom: number[] = [];
        let cx = 0;
        let cy = 0;
        for (const ring of f.rings) {
          ring.forEach(([x, y], k) => {
            if (k === 0) geom.push((1 << 3) | 1);
            if (k === 1) geom.push(((ring.length - 1) << 3) | 2);
            geom.push(zz(x - cx), zz(y - cy));
            cx = x;
            cy = y;
          });
          geom.push((1 << 3) | 7);
        }
        q.writePackedVarint(4, geom);
      }, null);
    }
    p.writeStringField(3, 'class');
    for (const c of classes) p.writeMessage(4, (__: unknown, q: PbfWriter) => q.writeStringField(1, c), null);
    p.writeVarintField(5, extent);
  }, null);
  return pbf.finish();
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

describe('water', () => {
  it('decodes OpenMapTiles water polygons into world coordinates', () => {
    const data = waterTile([
      { cls: 'ocean', rings: [[[0, 0], [4096, 0], [4096, 2048], [0, 2048]]] },
      { cls: 'lake', rings: [[[1024, 3072], [2048, 3072], [2048, 4000], [1024, 4000]]] },
      { cls: 'swimming_pool', rings: [[[10, 10], [20, 10], [20, 20], [10, 20]]] },
    ]);
    const polys = parseWaterTile(data, 1, 1, 0);
    expect(polys.map((p) => p.kind)).toEqual([OCEAN, INLAND_WATER]);
    expect(polys[0].rings[0][2]).toEqual([1, 0.25]);
  });

  it('fills polygons with holes onto grid vertices, ocean winning over inland water', () => {
    const xs = Float64Array.from({ length: 10 }, (_, i) => i / 9);
    const ys = Float64Array.from({ length: 10 }, (_, j) => j / 9);
    const square = (a: number, b: number): [number, number][] => [[a, a], [b, a], [b, b], [a, b]];
    const mask = rasterize(
      [
        { kind: INLAND_WATER, rings: [square(-0.01, 1.01)] },
        { kind: OCEAN, rings: [square(0.15, 0.85), square(0.4, 0.6)] },
      ],
      xs,
      ys,
    );
    expect(mask[0]).toBe(INLAND_WATER);
    expect(mask[2 * 10 + 2]).toBe(OCEAN);
    expect(mask[4 * 10 + 4]).toBe(INLAND_WATER); // inside the hole
  });

  it('flattens ocean to the base, keeps a coast step, colors water as band 0 and marks home', () => {
    const grid = cone();
    const water = new Uint8Array(grid.cols * grid.rows);
    for (let j = 0; j < grid.rows; j++) for (let i = 0; i < 5; i++) water[j * grid.cols + i] = OCEAN; // west strip
    const solid = buildSolid(grid, { sizeMm: 120, baseMm: 1.5, exaggeration: 2 }, water);
    const z = (v: number) => solid.positions[v * 3 + 2];
    expect(z(0)).toBe(1.5);
    const landZ = Array.from({ length: grid.cols * grid.rows }, (_, v) => v).filter((v) => water[v] === LAND).map(z);
    expect(Math.min(...landZ)).toBeCloseTo(1.5 + COAST_STEP_MM, 5);

    const bands = defaultBands(grid, water);
    const home = projectToModel(grid, solid, [grid.xs[20], grid.ys[10]])!;
    expect(home[0]).toBeCloseTo((20 / 29) * solid.widthMm, 5);
    const fb = triangleBands(solid, grid, bands, water, { x: home[0], y: home[1], radius: 3 });
    expect(fb[0]).toBe(0); // first cell is in the ocean strip
    const top = Array.from(fb.slice(0, solid.topCount));
    expect(top.filter((b) => b === 4).length).toBeGreaterThan(0); // home pin
    // Land never uses the water band.
    const landTri = top.findIndex((_, f) => [0, 1, 2].every((k) => water[solid.triangles[f * 3 + k]] === LAND));
    expect(fb[landTri]).toBeGreaterThan(0);
    expect(projectToModel(grid, solid, toWorld(0, 0))).toBeNull();
  });
});

describe('printed preview', () => {
  it('stacks whole layers per sample and encloses the same volume as the columns', () => {
    const grid = cone(12, 9);
    const solid = buildSolid(grid, { sizeMm: 60, baseMm: 1.5, exaggeration: 2 });
    const colors = vertexBands(solid, grid, defaultBands(grid));
    const layer = 0.2;
    const m = buildPrintedPreview(solid, grid.cols, grid.rows, colors, layer);
    const p = m.positions;
    let vol = 0;
    for (let k = 0; k < p.length; k += 9) {
      vol += (p[k] * (p[k + 4] * p[k + 8] - p[k + 5] * p[k + 7]) - p[k + 1] * (p[k + 3] * p[k + 8] - p[k + 5] * p[k + 6]) + p[k + 2] * (p[k + 3] * p[k + 7] - p[k + 4] * p[k + 6])) / 6;
    }
    const dx = solid.widthMm / (grid.cols - 1);
    const dy = solid.heightMm / (grid.rows - 1);
    let expected = 0;
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const v = j * grid.cols + i;
        const w = (i === 0 || i === grid.cols - 1 ? 0.5 : 1) * dx;
        const h = (j === 0 || j === grid.rows - 1 ? 0.5 : 1) * dy;
        expected += w * h * Math.round(solid.positions[v * 3 + 2] / layer) * layer;
      }
    }
    expect(vol).toBeCloseTo(expected, 3);
    for (let k = 2; k < p.length; k += 3) expect(Math.abs(p[k] / layer - Math.round(p[k] / layer))).toBeLessThan(1e-4);
    expect([...new Set(m.colorIndex)].sort()).toEqual([...new Set(colors), 0].filter((c, i, a) => a.indexOf(c) === i).sort());
  });
});

describe('3mf', () => {
  it('encodes Bambu/Prusa paint states', () => {
    expect(paintCode(5)).toBe('2C');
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
