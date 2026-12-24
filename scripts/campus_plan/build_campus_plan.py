#!/usr/bin/env python3
"""Build docs/assets/js/campus-plan.js from the bundled OpenStreetMap extract.

Data: © OpenStreetMap contributors, ODbL (scripts/campus_plan/campus.osm).
The extract is projected into a local x/z scene frame (z negative = into campus,
gate at 0,64) so the stylized Three.js model can follow the real footprint.

Run from the repo root:
    python3 scripts/campus_plan/build_campus_plan.py
"""

from __future__ import annotations

import json
import math
import pathlib
import xml.etree.ElementTree as ET

from shapely.geometry import Polygon

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
OSM_FILE = HERE / "campus.osm"
OUT_FILE = REPO / "docs" / "assets" / "js" / "campus-plan.js"

# Fixed projection shared with three-campus.js (see docs/ARCHITECTURE.md).
LAT0, LON0 = 17.4377011, 78.7165452
MLAT, MLON = 111132.0, 111320.0 * math.cos(math.radians(LAT0))
GATE_LAT, GATE_LON = 17.437986, 78.717731
FACE = (-0.935, -0.354)  # entry road direction in local metres
SCALE = 0.5


def en(lat: float, lon: float) -> tuple[float, float]:
    return (lon - LON0) * MLON, (lat - LAT0) * MLAT


GATE_E, GATE_N = en(GATE_LAT, GATE_LON)
_f_len = math.hypot(*FACE)
FX, FY = FACE[0] / _f_len, FACE[1] / _f_len
RX, RY = FY, -FX


def scene(lat: float, lon: float) -> tuple[float, float]:
    e, n = en(lat, lon)
    dx, dy = e - GATE_E, n - GATE_N
    return (dx * RX + dy * RY) * SCALE, -(dx * FX + dy * FY) * SCALE + 64.0


def r2(v: float) -> float:
    return round(v, 2)


def load() -> tuple[dict, dict]:
    root = ET.parse(OSM_FILE).getroot()
    nodes = {
        n.get("id"): (float(n.get("lat")), float(n.get("lon")))
        for n in root.findall("node")
    }
    ways = {}
    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        pts = [
            scene(*nodes[nd.get("ref")])
            for nd in w.findall("nd")
            if nd.get("ref") in nodes
        ]
        ways[w.get("id")] = (tags, pts)
    return nodes, ways


def local_coords(poly: list[tuple[float, float]], c: tuple[float, float], ry: float):
    """Rotate world x/z by -ry about c (inverse of Three.js rotateY(ry))."""
    co, si = math.cos(ry), math.sin(ry)
    out = []
    for x, z in poly:
        dx, dz = x - c[0], z - c[1]
        out.append((dx * co - dz * si, dx * si + dz * co))
    return out


def shape_info(pts: list[tuple[float, float]], ry: float | None = None):
    p = Polygon(pts)
    c = p.centroid
    if ry is None:
        mrr = p.minimum_rotated_rectangle
        corners = list(mrr.exterior.coords)[:4]
        e1 = (corners[1][0] - corners[0][0], corners[1][1] - corners[0][1])
        e2 = (corners[2][0] - corners[1][0], corners[2][1] - corners[1][1])
        l1, l2 = math.hypot(*e1), math.hypot(*e2)
        edge = e1 if l1 >= l2 else e2
        ang = math.atan2(edge[1], edge[0])
        ry = -ang
    # normalise to (-pi, pi]
    while ry > math.pi:
        ry -= 2 * math.pi
    while ry <= -math.pi:
        ry += 2 * math.pi
    loc = local_coords(pts, (c.x, c.y), ry)
    xs = [q[0] for q in loc]
    zs = [q[1] for q in loc]
    return {
        "c": [r2(c.x), r2(c.y)],
        "w": r2(max(xs) - min(xs)),
        "d": r2(max(zs) - min(zs)),
        "ry": round(ry, 3),
        "local": [[r2(x), r2(z)] for x, z in loc[:-1]]
        if loc[0] == loc[-1]
        else [[r2(x), r2(z)] for x, z in loc],
    }


def poly_out(pts):
    out = [[r2(x), r2(z)] for x, z in pts]
    if len(out) > 2 and out[0] == out[-1]:
        out = out[:-1]
    return out


def main() -> None:
    _, ways = load()

    def pts(wid: str):
        return ways[wid][1]

    # --- boundary + gate ---------------------------------------------------
    boundary = poly_out(pts("737994008"))
    gate = [0.0, 64.0]

    # --- roads --------------------------------------------------------------
    road_specs = [
        ("51968629", "tertiary", 10.0),
        ("51758201", "tertiary", 9.0),
        ("355929087", "residential", 6.0),
        ("809901154", "residential", 5.0),
        ("355929984", "track", 3.2),
        ("355927776", "track", 3.2),
        ("355928881", "track", 3.2),
        ("355928214", "track", 2.6),
        ("355928955", "track", 2.6),
        ("355930732", "track", 2.6),
        ("355930606", "track", 2.8),
        ("355930822", "track", 2.8),
        ("1161578174", "service", 7.0),
        ("1161578173", "service", 7.0),
        ("1051811297", "loop", 6.2),
        ("1051811302", "service", 5.2),
        ("1051811303", "service", 5.2),
        ("1051811307", "service", 5.2),
        ("1051811298", "service", 4.6),
        ("1051811299", "service", 4.6),
        ("1051811300", "service", 4.6),
        ("1051811301", "service", 4.0),
    ]
    roads = []
    for wid, kind, width in road_specs:
        roads.append(
            {"osm": wid, "kind": kind, "width": width, "pts": poly_out(pts(wid))}
        )
    # The long bypass approaches are clipped to the 760-unit ground plane.
    for rd in roads:
        rd["pts"] = [[x, z] for x, z in rd["pts"] if -330 < x < 330 and -330 < z < 330]
    roads = [rd for rd in roads if len(rd["pts"]) >= 2]

    running = []
    for wid in ("1051811304", "1051811305", "1051811306"):
        running.append({"osm": wid, "pts": poly_out(pts(wid))})

    # --- named buildings with hand-checked local frames ----------------------
    bspecs = {
        "mallikarjuna": ("1051811295", 0.834, 4),
        "sathyam": ("886481355", -0.741, 0),
        "sathyamCourtyard": ("886481356", -0.741, 0),
        "block2": ("1051811296", -0.747, 3),
        "auditorium": ("1051811313", -2.31, 1),
        "girlshostel": ("1051811314", -2.33, 4),
        "boyshostel": ("1051811315", -0.815, 4),
        "externalResidential": ("1051811316", -2.386, 3),
        "parking": ("1051811317", -0.754, 0),
        "garden": ("1051811310", 2.398, 0),
        "playground": ("1051811325", 0.815, 0),
        "generatorRoom": ("1051811323", None, 1),
        "feesBlock": ("1051811324", None, 2),
        "libraryPoi": ("1051811311", -0.741, 0),
        "cafeteriaPoi": ("1051811312", -0.741, 0),
        "serviceQuarters": ("1051811332", None, 0),
    }
    buildings = {}
    for key, (wid, ry, levels) in bspecs.items():
        info = shape_info(pts(wid), ry)
        info.update({"osm": wid, "poly": poly_out(pts(wid)), "levels": levels})
        buildings[key] = info

    # --- labs cluster --------------------------------------------------------
    lab_specs = [
        ("mechanical", "1051811318", "Mechanical Lab"),
        ("workshop", "1051811319", "Workshop"),
        ("chemistry", "1051811320", "Chemistry Lab"),
        ("block3Main", "1051811321", "Block 3 · Labs"),
        ("block3Annex", "1051811322", "Block 3 annex"),
    ]
    buildings["labs"] = []
    for key, wid, name in lab_specs:
        info = shape_info(pts(wid), None)
        info.update({"key": key, "osm": wid, "name": name, "poly": poly_out(pts(wid))})
        buildings["labs"].append(info)

    # --- sports courts / fields ---------------------------------------------
    sport_specs = [
        ("basketball", "1051811308", "Basketball court", None),
        ("cricketNearGate", "1051811309", "Cricket practice pitch", None),
        ("badminton", "1051811326", "Badminton court", None),
        ("volleyball", "1051811327", "Volleyball court", None),
        ("sandPit", "1051811328", "Sand pit", None),
        ("longJump", "1051811329", "Long Jump Pit", None),
        ("cricketField", "1051811330", "ACE Cricket Field", None),
        ("footballField", "1051811331", "ACE Football field", None),
    ]
    sports = {}
    for key, wid, name, ry in sport_specs:
        info = shape_info(pts(wid), ry)
        info.update({"osm": wid, "name": name, "poly": poly_out(pts(wid))})
        sports[key] = info

    plan = {
        "meta": {
            "source": "© OpenStreetMap contributors, ODbL",
            "url": "https://www.openstreetmap.org/way/",
            "extract": "scripts/campus_plan/campus.osm",
            "transform": {
                "lat0": LAT0,
                "lon0": LON0,
                "mlat": MLAT,
                "mlon": round(MLON, 3),
                "gateLat": GATE_LAT,
                "gateLon": GATE_LON,
                "gateScene": gate,
                "face": [round(FX, 4), round(FY, 4)],
                "scale": SCALE,
            },
            "note": "Transformed OSM footprint/context used as reference for a stylized illustration; not a surveyed map.",
        },
        "gate": gate,
        "boundary": boundary,
        "roads": roads,
        "running": running,
        "buildings": buildings,
        "sports": sports,
    }

    js = (
        "/* Generated by scripts/campus_plan/build_campus_plan.py — do not edit by hand.\n"
        "   Source: scripts/campus_plan/campus.osm, © OpenStreetMap contributors (ODbL).\n"
        "   Local x/z scene frame: gate at (0,64), campus toward −z; see meta.transform. */\n"
        "export const CAMPUS_PLAN = " + json.dumps(plan, separators=(",", ":")) + ";\n"
    )
    OUT_FILE.write_text(js, encoding="utf-8")
    print(f"wrote {OUT_FILE.relative_to(REPO)} ({len(js):,} bytes)")
    for key in (
        "mallikarjuna",
        "sathyam",
        "block2",
        "auditorium",
        "girlshostel",
        "boyshostel",
        "externalResidential",
        "garden",
        "playground",
        "parking",
    ):
        b = buildings[key]
        print(f"  {key:20s} c={b['c']} {b['w']}×{b['d']} ry={b['ry']}")
    for l in buildings["labs"]:
        print(f"  lab {l['key']:14s} c={l['c']} {l['w']}×{l['d']} ry={l['ry']}")
    for key, s in sports.items():
        print(f"  sport {key:16s} c={s['c']} {s['w']}×{s['d']} ry={s['ry']}")


if __name__ == "__main__":
    main()
