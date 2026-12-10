# Terrain

Pick a place on a map, draw a rectangle, and get a printable 3D terrain model colored by altitude bands,
exported as a 3MF for Bambu Studio. Deployed to https://terrain.trom.dev. Static site, no backend, no database.

## How it works

- **Map and search:** Leaflet with OpenStreetMap tiles; place search via Nominatim (free, no key, max 1 request/s).
- **Elevation:** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles) in Terrarium PNG encoding
  (`elevation = R*256 + G + B/256 - 32768` m), fetched straight from S3 in the browser (CORS `*`, no key, zoom 0-15).
- **Water** (`src/water.ts`): OSM water polygons from [OpenFreeMap](https://openfreemap.org) vector tiles
  (OpenMapTiles `water` layer, free, no key), scanline-filled onto the grid. Ocean is flattened to the base with a
  0.6 mm step up to land, so coastlines are crisp; all water is colored as band 1. Elevation below sea level
  (Terrarium has sea-floor depths and bad pixels) is clamped to 0. If the water tiles fail, elevation alone is used.
- **Home pin:** tap "Home pin", then the map. It's saved locally and painted as a red disc (filament 5) on the model.
- **Mesh** (`src/mesh.ts`): the height grid becomes a closed solid in mm: top surface, side walls, and a flat base.
  Size, base thickness and vertical exaggeration are adjustable.
- **Colors:** areas with water and no mountains (highest point under 400 m) get water, a tan beach (the first land
  layer) and green. Other areas get 4 bands: water/sea, lowland, rock, snow. Water areas smaller than the
  "Smallest lake" slider (diameter on the print, default 4 mm) become land. In the preview, colors follow the layer
  outlines. In the 3MF each top triangle is painted by its mean altitude.
- **Viewer:** three.js with OrbitControls. The default "As printed" view (`src/preview.ts`) cuts the surface along
  half-layer contour lines, so each layer has smooth outlines like a real print. The sea is one flat layer and the
  shoreline is drawn where a smoothed land/sea field crosses 0.5. The "Smoothing" slider blurs elevation and
  shoreline to remove pixel noise. Layer height is chosen in the panel, at the chosen layer height, with layer lines and the colors the filaments will print, including
  filament 1 on the sides and bottom. "Smooth" shows the raw mesh. G-code still comes from Bambu Studio.
- **Export** (`src/threemf.ts`):
  - *3MF (painted)*: per-triangle `paint_color` (Bambu Studio) and `slic3rpe:mmu_segmentation` (Prusa/Orca),
    so the bands show up as color painting on filaments 1-4.
  - *3MF (standard colors)*: core-spec `<basematerials>` with per-triangle `pid`/`p1`; Bambu Studio 2.5+ offers to
    turn these into filaments on import.
  - The panel also lists the Z height of each band change, for printing with layer color changes instead.

## Checks

`npm run typecheck`, `npm test`, `npm run build` (runs both before `vite build`).
