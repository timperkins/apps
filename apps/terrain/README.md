# Terrain

Pick a place on a map, draw a rectangle, and get a printable 3D terrain model colored by altitude bands,
exported as a 3MF for Bambu Studio. Deployed to https://terrain.trom.dev. Static site, no backend, no database.

## How it works

- **Map and search:** Leaflet with OpenStreetMap tiles; place search via Nominatim (free, no key, max 1 request/s).
- **Elevation:** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles) in Terrarium PNG encoding
  (`elevation = R*256 + G + B/256 - 32768` m), fetched straight from S3 in the browser (CORS `*`, no key, zoom 0-15).
- **Mesh** (`src/mesh.ts`): the height grid becomes a closed solid in mm: top surface, side walls, and a flat base.
  Size, base thickness and vertical exaggeration are adjustable.
- **Colors:** 4 bands by default (sea if the area touches sea level, then lowland, rock, snow). Each top triangle
  takes the band of its mean altitude.
- **Viewer:** three.js with OrbitControls and auto-spin.
- **Export** (`src/threemf.ts`):
  - *3MF (painted)*: per-triangle `paint_color` (Bambu Studio) and `slic3rpe:mmu_segmentation` (Prusa/Orca),
    so the bands show up as color painting on filaments 1-4.
  - *3MF (standard colors)*: core-spec `<basematerials>` with per-triangle `pid`/`p1`; Bambu Studio 2.5+ offers to
    turn these into filaments on import.
  - The panel also lists the Z height of each band change, for printing with layer color changes instead.

## Checks

`npm run typecheck`, `npm test`, `npm run build` (runs both before `vite build`).
