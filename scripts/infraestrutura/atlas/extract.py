"""Derive the Infrastructure-only A0 reference, in the park's local XZ plane.

    python extract.py <original.pdf> <review-inventory.json> <legacy.json> <output>
The output contains no page text, business data, street addresses or tree graphics.
"""

import hashlib
import itertools
import json
import math
import sys
from pathlib import Path

import numpy as np
import pymupdf as m
import shapely as sp
import source as base
from scipy.spatial import Delaunay, cKDTree
from shapely.affinity import affine_transform
from shapely.geometry import Point, shape

plan, review, legacy, output = map(Path, sys.argv[1:])
digest = hashlib.sha256(plan.read_bytes()).hexdigest()
if digest != "b0e22da1324aeb8e236e4b17ed50a527c4ebd84392fab0d2ee4f3e82861a5f98":
    raise ValueError(
        "A planta mudou. Revise camadas, escala e controles antes de registrar a nova versão."
    )
doc = m.open(plan)
p = doc[0]
R = p.rotation_matrix
d = p.get_drawings(extended=True)


def xy(P):
    return tuple(round(k, 4) for k in P * R)


def row(x):
    r = x["rect"] * R
    return [
        (round((r.x0 + r.x1) / 2, 5), round((r.y0 + r.y1) / 2, 5)),
        (round(r.width, 2), round(r.height, 2)),
    ]


def paths(name):
    return [x for x in d if name in x.get("layer", "")]


def circ(x):
    return (
        x["type"] == "s"
        and len(x["items"]) == 4
        and all(i[0] == "c" for i in x["items"])
    )


# Match the 404 recurring CAD circles to the earlier layout in two stages. Wells establish orientation.


def index(k="TRICA", diam=2):
    return np.array([row(x)[0] for x in paths(k) if circ(x) and row(x)[1][0] < diam])


L = json.load(legacy.open())
P = index()
J = [x for x in L["n"] if x["type"] == "POLE"]
G = np.array([x["position"] for x in J])
K = cKDTree(G)


def MP(X):
    return np.c_[X, np.ones(len(X))]


def fit(X, Y):
    return np.linalg.lstsq(MP(X), Y, rcond=None)[0]


a0w = np.array(
    [r for r, b in [row(v) for v in paths("HIDRÁ") if circ(v)] if b[0] == 7.3]
)
ow = np.array([x["position"] for x in L["w"] if x["type"] == "well"])[[2, 0, 3, 1]]
F = fit(a0w, ow)
for s in [1, 0.41, 0.24, 0.12, 0.05, 0.04, 0.022, 0.016, 0.009, 0.006]:
    W = MP(P) @ F
    diff, legacy_index = K.query(W)
    ii = diff < s
    if ii.sum() < 8:
        break
    F = fit(P[ii], G[legacy_index[ii]])
assert len(P) == 406 and ii.sum() == 404 and len(set(legacy_index[ii])) == 404
inventory = base.reference(review)


def dataset(category):
    return {k: shape(g) for k, (cls, g) in inventory.items() if cls == category}


lots = dataset("SELLABLE_LOT")
soil = dataset("QUADRA")


def itempoints(item):
    kind = item[0]
    if kind == "qu":
        r = item[1]
        return [xy(i) for i in (r.ul, r.ur, r.lr, r.ll, r.ul)]
    if kind == "re":
        r = item[1]
        return [xy(i) for i in (r.tl, r.tr, r.br, r.bl, r.tl)]
    if kind == "l":
        return [xy(i) for i in item[1:]]
    if kind == "c":
        a, b, c, d = [np.array(xy(v)) for v in item[1:]]
        return [
            tuple(
                (1 - k) ** 3 * a
                + 3 * (1 - k) ** 2 * k * b
                + 3 * (1 - k) * k * k * c
                + k**3 * d
            )
            for k in np.linspace(0, 1, 11)
        ]
    raise ValueError(kind)


def lines(l):
    return [
        sp.LineString(itempoints(i))
        for x in paths(l)
        if x["type"] == "s"
        for i in x["items"]
    ]


def polys(ls, tol=0.3):
    from shapely.ops import polygonize, snap

    a = sp.MultiLineString(ls)
    return sorted(
        polygonize(sp.unary_union(snap(a, a, tol))), key=lambda p: p.area, reverse=True
    )


def transformed(g, M=F):
    return affine_transform(g, [M[0, 0], M[1, 0], M[0, 1], M[1, 1], *M[2]])


cell = [
    g for g in polys(lines("INFRA-RUAS") + lines("LOTES - "), 0.12) if g.area > 1000
]
a0lot = [transformed(g) for g in cell]


def match(g, allShapes):
    b = [
        (g.intersection(o).area / max(g.area, o.area), k)
        for k, o in allShapes.items()
        if g.intersects(o)
    ]
    return sorted(b, reverse=True)


keys = {k: match(cell0, lots) for k, cell0 in enumerate(a0lot)}
mapped = {k: q[0][1] for k, q in keys.items() if q and q[0][0] > 0.45}


def word(g):
    return [x[4] for x in text if g.contains(Point(x[-1]))]


text = [
    [*x, xy(m.Point((x[0] + x[2]) / 2, (x[1] + x[3]) / 2))]
    for x in p.get_text("words")
    if x[4].strip()
]
source = {v: cell[k] for k, v in mapped.items()}
assert len(source) == len(mapped) == len(lots) == 277
for k, g in source.items():
    if k.startswith("Q-"):
        numbers = word(g)
        assert k[-2:] in numbers or str(int(k[-2:])) in numbers, k


def filt(k):
    return k.split("-")[1] if k.startswith("Q-") else "A"


def corners(g):
    x, y, X, Y = g.bounds
    return [(x, y), (X, y), (x, Y), (X, Y)]


def controls():
    a = {}
    for k, g in sorted(source.items()):
        if filt(k) in ["R", "S", "A"]:
            continue
        for orig, tar in zip(corners(g), corners(lots[k])):
            a[(orig, k)] = tar
    for q, b in [
        ("N", (1389.4, 903.9, 1734.2, 967.7)),
        ("C", (2043.8, 1295.8, 2313.2, 1453.9)),
        ("B", (2047.8, 1474.8, 2314.0, 1614.1)),
        ("A", (2048, 1635.9, 2328.0, 1813)),
    ]:
        k = "QUADRA-" + q
        for orig, tar in zip(corners(sp.box(*b)), corners(soil[k])):
            a[(orig, k)] = tar
    # Edges of the green service compound and the restrooms to the east of N.
    for orig, tar in zip(
        corners(sp.box(1754.9, 905.4, 2005.8, 968.8)),
        [(2.96, -10.966), (12.73, -10.966), (2.96, -8.733), (12.73, -8.733)],
    ):
        a[(orig, "N2")] = tar
    # Surrounding frame includes non-cadastral areas for which the global affine is the reference.
    for u in [0, 530, 760, 1200, 1650, 2050, 2450, 2700, 3370]:
        for v in [0, 735, 1990, 2384]:
            a[((u, v), "frame")] = [u, v, 1] @ F
    for u in [0, 530, 2630, 3370]:
        for v in [1000, 1200, 1400, 1650]:
            a[((u, v), "frame")] = [u, v, 1] @ F
    groups = []
    for (u, k), s in a.items():
        g = next((g for g in groups if math.dist(g[0][0], u) < 4.5), None)
        if g:
            g.append((u, s, k))
        else:
            groups.append([(u, s, k)])
    ini = np.array([np.mean([t[0] for t in grp], axis=0) for grp in groups])
    dst = np.array([np.mean([t[1] for t in grp], axis=0) for grp in groups])
    return ini, dst, groups


ini, dst, grp = controls()
dst = 0.84 * dst + 0.16 * (MP(ini) @ F)
D = Delaunay(ini)


def proj(X):
    pts = np.array(X)
    t = D.find_simplex(pts)
    assert min(t) >= 0
    b = np.einsum("ijk,ik->ij", D.transform[t, :2], pts - D.transform[t, 2])
    return np.einsum("ijk,ij->ik", dst[D.simplices[t]], np.c_[b, 1 - b.sum(1)])


A = ini[D.simplices]
B = dst[D.simplices]
assert np.all(
    np.linalg.det(B[:, 1:] - B[:, 0:1]) * np.linalg.det(A[:, 1:] - A[:, 0:1]) > 0
)
assert len(ini) == 385 and len(A) == 738


# Each Civil 3D wide stroke was exported as a pair of triangles per segment.
# Recover its centreline and split at triangle boundaries before warping it.
def wires():
    for l in ("HIDRAN", "HIDRÁ"):
        for x in paths(l):
            _center, dim = row(x)
            if x["type"] != "fs" or not 21418 < x["seqno"] < 21646 or max(dim) <= 7:
                continue
            it = x["items"]
            strip = np.array([xy(i[1]) for i in it])
            assert len(strip) % 6 == 0
            knots = np.array(
                [((strip[i] + strip[i + 1]) / 2) for i in range(0, len(strip), 6)]
                + [(strip[-2] + strip[-1]) / 2]
            )
            yield l, x["seqno"], knots


def fragment(knots):
    edges = np.concatenate(
        [
            s[:, [0, 1]]
            for s in [D.simplices, D.simplices[:, [1, 2, 0]], D.simplices[:, [2, 0, 1]]]
        ]
    )
    a, b = np.transpose(ini[edges], [1, 0, 2])

    def cross(j, k):
        return j[..., 0] * k[..., 1] - k[..., 0] * j[..., 1]

    pts = [knots[0]]
    for h, k in itertools.pairwise(knots):
        with np.errstate(all="ignore"):
            v = k - h
            u = b - a
            z = cross(v, u)
            t = cross(a - h, u) / z
            y = cross(a - h, v) / z
            for q in sorted(
                set(np.round(t[(y >= 0) & (y <= 1) & (t > 0) & (t < 1)], 7))
            ):
                pts.append(h + q * v)
            pts.append(k)
    return np.array(pts)


def rounded(x, digits=7):
    return np.round(x, digits).tolist()


symbols = {x["seqno"]: x for x in d if "seqno" in x}
points = []


def station(seq, code, kind, lot=None):
    draw = symbols[seq]
    uv = row(draw)[0]
    owners = [k for k, g in source.items() if g.covers(Point(uv))]
    if lot:
        assert not owners and source[lot].distance(Point(uv)) < 12
    if len(owners) > 1:
        raise ValueError((code, owners))
    xz = proj([uv])[0]
    points.append(
        {
            "code": code,
            "kind": kind,
            "seq": seq,
            "layer": draw["layer"],
            "uv": uv,
            "xz": rounded(xz),
            "lot": lot or next(iter(owners), None),
        }
    )


# At boundaries these six pole centres and one irrigator are just outside the
# printed line. These explicit display anchors were reviewed individually.
borders = {
    288: "Q-F-01",
    251: "Q-U-08",
    246: "Q-U-12",
    255: "Q-G-07",
    182: "EXPORURAL-AREA-56878",
    352: "Q-D-07",
}
extra = {12: "pole-a0-001", 380: "pole-a0-002"}
poles = [x for x in paths("TRICA") if circ(x) and row(x)[1][0] < 2]
for i, v in enumerate(poles):
    marker = J[legacy_index[i]]["sourceMarkerId"] if ii[i] else extra[i]
    station(v["seqno"], marker, "pole", borders.get(int(marker[-3:])))
assert len({x["code"] for x in points}) == 406
assert sum(bool(x["lot"]) for x in points) == 141
for i, v in enumerate(x for x in paths("IRRIG") if circ(x) and row(x)[1][0] < 4):
    station(
        v["seqno"],
        f"irrigation-{i + 1:02d}",
        "irrigation",
        "Q-S-05" if v["seqno"] == 18970 else None,
    )

# Deduplication is by symbol, not by drawing operation (several outlines repeat).
for i, seq in enumerate(
    [
        19375,
        19387,
        19493,
        19395,
        19479,
        19527,
        19551,
        19509,
        19435,
        19465,
        19559,
        19517,
        19525,
        19587,
        19614,
        19641,
    ]
):
    station(seq, f"hydrant-{i + 1:02d}", "hydrant")
for i, seq in enumerate([21527, 21624, 21463, 21588]):
    station(seq, f"well-{i + 1:02d}", "well")
for family, offset, sequences in [
    ("elevated", 1, [23719, 23718, 23717]),
    ("cooperative", 1, [21378, 21379, 21380]),
    ("isolated", 2, [21387, 21430, 21539]),
]:
    for i, seq in enumerate(sequences):
        station(seq, f"reservoir-{family}-{offset + i:02d}", "reservoir")
for i, seq in enumerate([23726, 23733, 23740]):
    station(seq, f"hydraulic-a0-{i + 1:02d}", "other")
station(21429, "corsan-entry", "supply")
assert len(points) == 460 and len({p["seq"] for p in points}) == 460

routes = []
intersections = {}
# Two pipe ends on a shared cadastral boundary. Tie only that endpoint to the
# same border in XZ. Keep the source vertex in uv, with no extension beyond.
touch = {21554: (0, "Q-P-03"), 21552: (-1, "Q-U-01")}
for network, layer, expected, n, l in [
    ("hydrant_supply", "HIDRAN", 36, 6, 27),
    ("distribution", "HIDRÁ", 98, 29, 118),
]:
    incoming = []
    result = []
    for category, seq, knots in wires():
        if category != layer:
            continue
        incoming.append(knots)
        uv = fragment(knots)
        route = proj(uv)
        if seq in touch:
            j, k = touch[seq]
            assert (
                source[k].intersects(sp.LineString(knots))
                and source[k].boundary.distance(Point(knots[j])) < 0.03
            )
            assert lots[k].boundary.distance(Point(route[j])) < 0.1
            route[j][0] = math.ceil(lots[k].bounds[0] * 1e7) * 1e-7
        keep = np.insert(np.linalg.norm(np.diff(route, axis=0), axis=1) > 1e-6, 0, True)
        path = rounded(route[keep])
        result.append(path)
        routes.append(
            {
                "seq": seq,
                "layer": symbols[seq]["layer"],
                "network": network,
                "knots": rounded(knots, 5),
                "uv": rounded(uv[keep], 6),
                "path": path,
            }
        )
    assert len(incoming) == n and sum(len(k) - 1 for k in incoming) == l

    def covered(geometries, paths):
        lines = sp.MultiLineString(paths)
        return {k for k, geom in geometries.items() if geom.intersects(lines)}

    targets = covered(source, incoming)
    observed = covered(lots, result)
    assert len(targets) == expected and targets == observed, (
        network,
        targets ^ observed,
    )
    intersections[network] = sorted(targets)
    print(network, n, "paths", l, "CAD sections", len(targets), "lots")

out = {
    "sha256": digest,
    "revision": "A0-2026-11-17",
    "affine": rounded(F, 11),
    "controls": rounded(np.c_[ini, dst], 8),
    "intersections": intersections,
    "points": points,
    "routes": routes,
}
output.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
print(len(points), "stations", len(routes), "routes", len(ini), "controls")
