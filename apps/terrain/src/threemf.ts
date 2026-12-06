import { strToU8, zipSync } from 'fflate';
import type { Solid } from './mesh';

/**
 * Encodes a filament index (1-based) the way PrusaSlicer/Bambu Studio store per-triangle color
 * painting (TriangleSelector serialization of an unsplit triangle): 1 -> "4", 2 -> "8", 3 -> "0C", 4 -> "1C".
 */
export function paintCode(filament: number): string {
  if (filament <= 0) return '';
  if (filament < 3) return (filament << 2).toString(16).toUpperCase();
  return `${(filament - 3).toString(16).toUpperCase()}C`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;

export type ColorMode = 'painted' | 'materials';

/**
 * Writes a single-object 3MF.
 * - painted: per-triangle `paint_color` (Bambu Studio) and `slic3rpe:mmu_segmentation` (PrusaSlicer/Orca)
 *   attributes, so the slicer shows the bands as color painting mapped to filaments 1..n.
 * - materials: core-spec <basematerials> with displaycolor and per-triangle pid/p1, which Bambu Studio
 *   2.5+ offers to convert into filaments on import ("Standard 3mf Import color").
 * Walls and bottom are left unpainted (they print with filament 1 / the first material).
 */
export function build3mf(solid: Solid, bands: Int8Array, colors: string[], mode: ColorMode): Uint8Array {
  const { positions, triangles } = solid;
  const parts: string[] = [];
  parts.push(
    `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06">\n`,
    ` <metadata name="Application">Terrain (terrain.trom.dev)</metadata>\n <metadata name="Title">Terrain</metadata>\n <resources>\n`,
  );
  if (mode === 'materials') {
    parts.push('  <basematerials id="1">\n');
    colors.forEach((c, i) => parts.push(`   <base name="Band ${i + 1}" displaycolor="${c.toUpperCase()}FF"/>\n`));
    parts.push('  </basematerials>\n');
  }
  parts.push(`  <object id="2" type="model" name="Terrain"${mode === 'materials' ? ' pid="1" pindex="0"' : ''}>\n   <mesh>\n    <vertices>\n`);
  const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString();
  for (let v = 0; v < positions.length; v += 3) {
    parts.push(`     <vertex x="${fmt(positions[v])}" y="${fmt(positions[v + 1])}" z="${fmt(positions[v + 2])}"/>\n`);
  }
  parts.push('    </vertices>\n    <triangles>\n');
  for (let f = 0; f < triangles.length / 3; f++) {
    const b = bands[f];
    let extra = '';
    if (b > 0 && mode === 'painted') {
      const code = paintCode(b + 1);
      extra = ` paint_color="${code}" slic3rpe:mmu_segmentation="${code}"`;
    } else if (b >= 0 && mode === 'materials') {
      extra = ` pid="1" p1="${b}"`;
    }
    parts.push(`     <triangle v1="${triangles[f * 3]}" v2="${triangles[f * 3 + 1]}" v3="${triangles[f * 3 + 2]}"${extra}/>\n`);
  }
  parts.push('    </triangles>\n   </mesh>\n  </object>\n </resources>\n <build>\n  <item objectid="2"/>\n </build>\n</model>\n');

  return zipSync(
    {
      '[Content_Types].xml': strToU8(CONTENT_TYPES),
      '_rels/.rels': strToU8(RELS),
      '3D/3dmodel.model': strToU8(parts.join('')),
    },
    { level: 6 },
  );
}
