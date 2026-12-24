# Campus plan pipeline (OpenStreetMap → `campus-plan.js`)

`docs/assets/js/campus-plan.js` is generated from the bundled OpenStreetMap
extract `campus.osm`. The scene uses it as real-world ground truth for the
footprint of the stylized Three.js campus (gate position, boundary, roads,
paths, building footprints and sports facilities).

- **Data:** `campus.osm` — © OpenStreetMap contributors, licensed under
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Only the small
  extract needed for the campus is bundled; it is parsed at build time and
  never fetched at runtime. No map tiles or external assets are loaded.
- **Notice:** The resulting model is a *stylized illustration*, not a surveyed
  map or official college publication. Building shapes/placements are
  approximate and signage/copy comes from the official tour + public videos
  cited in the guide.

## Regenerate

Requires Python 3.10+ and [Shapely](https://shapely.readthedocs.io/) ≥ 2.

```bash
python3 -m pip install -r scripts/campus_plan/requirements.txt
python3 scripts/campus_plan/build_campus_plan.py
```

The script rewrites `docs/assets/js/campus-plan.js` and prints the derived
centers/sizes for the main buildings and sports facilities. Commit both the
generator changes and the regenerated JS together.

## Projection / scene frame

The extract is projected into a local metric frame (`meta.transform` in the
generated module, constants at the top of `build_campus_plan.py`):

- Gate at scene `(0, 64)`, campus extending toward negative `z` (north = into
  campus); `FACE = (-0.935, -0.354)` is the entry-road direction, `SCALE = 0.5`
  keeps the grounds compact for the 3D scene.
- Each building is stored as a world center `c`, rotation `ry`, bounding
  width/depth `w`/`d`, and its footprint polygon in local `[x, z]` coordinates
  (`local`). `three-campus.js` uses those polygons directly (extruded prisms
  for Block 2 and other blocks) and `CAMPUS_PLAN` is imported lazily with the
  campus module.

## Files

| File | Purpose |
| --- | --- |
| `campus.osm` | Bundled OSM XML extract (nodes/ways/tags around ACE Ghatkesar) |
| `build_campus_plan.py` | Projects the extract and writes `docs/assets/js/campus-plan.js` |
| `requirements.txt` | Python dependency (`shapely`) for the generator |
| `../../docs/assets/js/campus-plan.js` | Generated module imported by `three-campus.js` |

Do not hand-edit `docs/assets/js/campus-plan.js`; change the generator (or the
OSM extract) and re-run it. When editing OSM-derived geometry, remember to
re-check the campus QA budget (`drawCalls` 11–75, `triangles` 10,001–130,000,
boot labels ≥ 6, 0 console errors).
