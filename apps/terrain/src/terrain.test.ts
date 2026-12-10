import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { PbfWriter } from 'pbf';
import { decodeTerrarium, toWorld, type HeightGrid } from './elevation';
import { blur, buildSolid, shoreTaper, COAST_STEP_MM, defaultBands, filterSmallWater, projectToModel, triangleBands } from './mesh';
import { build3mf, paintCode } from './threemf';
import { buildPrintedPreview } from './preview';
import { downsample, INLAND_WATER, LAND, OCEAN, parseWaterTile, rasterize } from './water';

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
  it('rounds the surface to whole layers with contour walls, keeping the volume', () => {
    const grid = cone(12, 9);
    const solid = buildSolid(grid, { sizeMm: 60, baseMm: 1.5, exaggeration: 2 });
    const faces = triangleBands(solid, grid, defaultBands(grid));
    const layer = 0.2;
    const m = buildPrintedPreview(solid, grid.cols, grid.rows, (f) => faces[f], layer);
    const vol = (p: ArrayLike<number>, idx?: ArrayLike<number>) => {
      let v = 0;
      const n = idx ? idx.length : p.length / 3;
      const at = (k: number, c: number) => p[(idx ? idx[k] : k) * 3 + c];
      for (let k = 0; k < n; k += 3) {
        v += (at(k, 0) * (at(k + 1, 1) * at(k + 2, 2) - at(k + 1, 2) * at(k + 2, 1)) - at(k, 1) * (at(k + 1, 0) * at(k + 2, 2) - at(k + 1, 2) * at(k + 2, 0)) + at(k, 2) * (at(k + 1, 0) * at(k + 2, 1) - at(k + 1, 1) * at(k + 2, 0))) / 6;
      }
      return v;
    };
    const area = solid.widthMm * solid.heightMm;
    const smooth = vol(solid.positions, solid.triangles);
    // Rounding to the nearest layer changes the volume by much less than half a layer over the whole area.
    expect(Math.abs(vol(m.positions) - smooth)).toBeLessThan(area * layer * 0.1);
    for (let k = 2; k < m.positions.length; k += 3) expect(Math.abs(m.positions[k] / layer - Math.round(m.positions[k] / layer))).toBeLessThan(1e-4);
    // Every wall is exactly one layer tall, or an outer wall from the bed.
    expect(m.wall.some((w) => w === 1)).toBe(true);
  });
});

describe('printed preview with a coast', () => {
  it('keeps the sea at one flat level and land at or above the land floor', () => {
    const grid = cone(16, 12);
    const water = new Uint8Array(grid.cols * grid.rows);
    const land = new Float32Array(grid.cols * grid.rows);
    for (let j = 0; j < grid.rows; j++)
      for (let i = 0; i < grid.cols; i++) {
        const v = j * grid.cols + i;
        land[v] = Math.min(1, Math.max(0, (i - 3.3) / 2)); // shoreline between columns 4 and 5
        if (land[v] < 0.5) water[v] = OCEAN;
      }
    const layer = 0.2;
    const solid = buildSolid(grid, { sizeMm: 80, baseMm: 1.5, exaggeration: 2, layerMm: layer }, water);
    const m = buildPrintedPreview(solid, grid.cols, grid.rows, () => 1, layer, { land: blur(land, grid.cols, grid.rows, 0.6) });
    const tops = new Set<number>();
    for (let k = 0; k < m.positions.length; k += 9) {
      if (m.wall[k / 3]) continue;
      const z = m.positions[k + 2];
      if (z > 0) tops.add(Math.round(z * 1000) / 1000);
    }
    const sorted = [...tops].sort((a, b) => a - b);
    expect(sorted[0]).toBeCloseTo(1.6, 5); // sea: base rounded to a layer
    expect(sorted[1]).toBeGreaterThanOrEqual(solid.landFloorMm - 1e-6); // nothing between sea and land
  });

  it('tapers land toward the sea as single-layer steps, with the sea still on one level', () => {
    const grid = cone(16, 12);
    const water = new Uint8Array(grid.cols * grid.rows);
    const land = new Float32Array(grid.cols * grid.rows);
    for (let j = 0; j < grid.rows; j++)
      for (let i = 0; i < grid.cols; i++) {
        const v = j * grid.cols + i;
        land[v] = Math.min(1, Math.max(0, (i - 3.3) / 2));
        if (land[v] < 0.5) water[v] = OCEAN;
      }
    for (let v = 0; v < grid.heights.length; v++) if (v % grid.cols < 9) grid.heights[v] = 2; // low coastal plain
    const layer = 0.2;
    const shore = blur(land, grid.cols, grid.rows, 0.6);
    const taper = shoreTaper((v) => shore[v] < 0.5, grid.cols, grid.rows, 4);
    const solid = buildSolid(grid, { sizeMm: 80, baseMm: 1.5, exaggeration: 2, layerMm: layer }, water, taper);
    const seaPieces: number[] = [];
    const landTops = new Set<number>();
    const m = buildPrintedPreview(solid, grid.cols, grid.rows, (_f, _x, _y, z, sea) => {
      if (sea) seaPieces.push(z);
      else landTops.add(Math.round(z * 1000) / 1000);
      return sea ? 0 : 1;
    }, layer, { land: shore });
    expect(Math.max(...seaPieces) - Math.min(...seaPieces)).toBeLessThan(1e-9);
    // Land now has layers between the sea and the land floor (the taper).
    expect([...landTops].some((z) => z > 1.7 && z < solid.landFloorMm - 1e-6)).toBe(true);
    // Walls are at most one layer tall except outer walls (which start at 0).
    for (let k = 0; k < m.positions.length; k += 9) {
      if (!m.wall[k / 3]) continue;
      const zs = [2, 5, 8].map((o) => m.positions[k + o]);
      if (Math.min(...zs) > 0) expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(layer + 1e-4);
    }
  });
});

describe('lowland colors and small lakes', () => {
  it('uses water, beach and green for lowland with water', () => {
    const grid = cone(10, 10);
    grid.max = 120;
    const water = new Uint8Array(100);
    water[0] = OCEAN;
    const bands = defaultBands(grid, water, 6);
    expect(bands.map((b) => b.color)).toEqual(['#2f6fd6', '#e3c88f', '#4f9a3c']);
    expect(bands[1].upTo).toBe(6);
    expect(defaultBands(cone(), water)).toHaveLength(4); // mountains keep the 4-band scheme
  });

  it('turns a supersampled mask into majority classes and ocean cover', () => {
    // 2 x 1 vertices, 3 x 3 samples each: left cell 6/9 ocean, right cell 3/9 lake.
    const fine = new Uint8Array(6 * 3);
    for (let r = 0; r < 3; r++) {
      fine[r * 6] = OCEAN;
      fine[r * 6 + 1] = OCEAN;
      fine[r * 6 + 3] = INLAND_WATER;
    }
    const { mask, oceanCover } = downsample(fine, 2, 1);
    expect(Array.from(mask)).toEqual([OCEAN, LAND]);
    expect(oceanCover[0]).toBeCloseTo(6 / 9);
    expect(oceanCover[1]).toBe(0);
  });

  it('drops water areas smaller than the minimum, keeping big ones', () => {
    const cols = 10;
    const water = new Uint8Array(100);
    water[2 * cols + 2] = INLAND_WATER; // 1-cell pond
    for (let j = 5; j < 10; j++) for (let i = 0; i < 10; i++) water[j * cols + i] = OCEAN; // big sea
    const out = filterSmallWater(water, cols, 10, 4);
    expect(out[2 * cols + 2]).toBe(LAND);
    expect(out[7 * cols + 3]).toBe(OCEAN);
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
