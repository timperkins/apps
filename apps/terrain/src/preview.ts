import type { Solid } from './mesh';

export interface PreviewMesh {
  positions: Float32Array; // non-indexed triangles, xyz per vertex
  colorIndex: Int8Array; // palette index per vertex
  wall: Float32Array; // 1 for vertical faces (where layer lines show), 0 otherwise
}

/**
 * The model as it will come off the printer: each grid sample becomes a column of whole layers
 * (a slicer prints a layer where the surface reaches its mid-height), so slopes show as layer steps.
 * Columns take their sample's color; outer walls and the bottom are unpainted, so they use color 0
 * (filament 1), as in the exported 3MF.
 */
export function buildPrintedPreview(solid: Solid, cols: number, rows: number, vertexColors: Int8Array, layerMm: number): PreviewMesh {
  const { positions, widthMm: W, heightMm: H } = solid;
  const dx = W / (cols - 1);
  const dy = H / (rows - 1);
  const hq = new Float32Array(cols * rows);
  for (let v = 0; v < cols * rows; v++) hq[v] = Math.max(1, Math.round(positions[v * 3 + 2] / layerMm)) * layerMm;
  // Cell edges: halfway between samples, clamped to the model's outline.
  const xe = (i: number) => Math.min(W, Math.max(0, (i - 0.5) * dx));
  const ye = (j: number) => Math.min(H, Math.max(0, H - (j - 0.5) * dy)); // row 0 is north (y = H)

  const pos: number[] = [];
  const ci: number[] = [];
  const wall: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], color: number, isWall: number) => {
    // a,b,c,d counter-clockwise seen from outside
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let k = 0; k < 6; k++) {
      ci.push(color);
      wall.push(isWall);
    }
  };

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const v = j * cols + i;
      const h = hq[v];
      const c = vertexColors[v];
      const x0 = xe(i);
      const x1 = xe(i + 1);
      const yN = ye(j);
      const yS = ye(j + 1);
      quad([x0, yS, h], [x1, yS, h], [x1, yN, h], [x0, yN, h], c, 0); // top

      // East side: shared with the next column, or the outer wall.
      if (i + 1 < cols) {
        const hn = hq[v + 1];
        if (h > hn) quad([x1, yS, hn], [x1, yN, hn], [x1, yN, h], [x1, yS, h], c, 1);
        else if (hn > h) quad([x1, yN, h], [x1, yS, h], [x1, yS, hn], [x1, yN, hn], vertexColors[v + 1], 1);
      } else quad([x1, yS, 0], [x1, yN, 0], [x1, yN, h], [x1, yS, h], 0, 1);
      // South side.
      if (j + 1 < rows) {
        const hn = hq[v + cols];
        if (h > hn) quad([x0, yS, hn], [x1, yS, hn], [x1, yS, h], [x0, yS, h], c, 1);
        else if (hn > h) quad([x1, yS, h], [x0, yS, h], [x0, yS, hn], [x1, yS, hn], vertexColors[v + cols], 1);
      } else quad([x0, yS, 0], [x1, yS, 0], [x1, yS, h], [x0, yS, h], 0, 1);
      if (i === 0) quad([x0, yN, 0], [x0, yS, 0], [x0, yS, h], [x0, yN, h], 0, 1); // west
      if (j === 0) quad([x1, yN, 0], [x0, yN, 0], [x0, yN, h], [x1, yN, h], 0, 1); // north
    }
  }
  quad([0, 0, 0], [0, H, 0], [W, H, 0], [W, 0, 0], 0, 0); // bottom, facing down
  return { positions: Float32Array.from(pos), colorIndex: Int8Array.from(ci), wall: Float32Array.from(wall) };
}
